"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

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
          title="Meeting tim lintas-role"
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
        title="Meeting tim lintas-role"
        description="Untuk tahap demo, rapat dijalankan lewat chat lintas-role. Fitur kamera dan audio (video meeting) disiapkan untuk tahap setelah demo."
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

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">Usulan PRD</Badge>
        <Badge tone="plan">Mode chat demo (tanpa kamera)</Badge>
      </div>

      <Card className="mb-6">
        <p className="mb-2.5 text-xs font-semibold tracking-[0.06em] text-[var(--fk-text-secondary)] uppercase">
          Peserta ruang rapat
        </p>
        <div className="flex flex-wrap gap-2">
          {PARTICIPANT_ROLES.map((role) => {
            const isYou = role === activeRole;
            return (
              <span
                key={role}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 text-xs font-semibold ${
                  isYou
                    ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                    : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-primary)]"
                }`}
              >
                <span aria-hidden="true" className="font-numeric">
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
      </Card>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <Card className="flex flex-col">
          <h2 className="mb-3 text-lg font-bold text-[var(--fk-text-primary)]">
            Chat rapat semua peran
          </h2>
          <div className="flex-1 space-y-3">
            {meetingMessages.map((msg) => {
              const isMine = msg.peran === activeRole;
              return (
                <div
                  key={msg.id}
                  className={`rounded-[12px] border p-3.5 ${
                    isMine
                      ? "border-[#BFDBFE] bg-[var(--fk-blue-50)]"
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
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                    {msg.teks}
                  </p>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSend} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="meeting-chat-input" className="sr-only">
              Tulis pesan rapat sebagai {ROLE_META[activeRole].label}
            </label>
            <input
              id="meeting-chat-input"
              type="text"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              placeholder={`Kirim sebagai ${ROLE_META[activeRole].label}`}
              className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="primary">
              Kirim pesan
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
            Notulen rapat (kanvas bersama)
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Sunting manual atau klik Rangkum ke notulen AI agar panel kanan menuliskan
            ringkasan diskusi langsung ke kotak ini.
          </p>
          <label htmlFor="meeting-notes" className="sr-only">
            Notulen rapat
          </label>
          <textarea
            id="meeting-notes"
            rows={10}
            value={meetingNotes}
            onChange={(event) => updateMeetingNotes(event.target.value, "pengguna")}
            className="mt-3 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white p-3 text-sm leading-relaxed text-[var(--fk-text-primary)]"
          />
        </Card>
      </div>
    </>
  );
}
