"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { buildBriefChoicePrompt } from "@/api/fase0Helpers";
import { STRATEGY_STAGE_META } from "@/api/mock";
import type { CopilotAudioAttachment, CopilotImageAttachment } from "@/api/types";
import { useAppState } from "./AppContext";
import {
  createDemoVoiceWavBlob,
  formatDurationSeconds,
  formatFileSizeId,
  MAX_IMAGES_PER_MESSAGE,
  validateAudioMeta,
  validateImageMeta,
} from "./copilotMedia";
import {
  IconClose,
  IconImage,
  IconMic,
  IconSend,
  IconTrash,
} from "./icons";
import { TransitionLink } from "./TransitionLink";
import { Button } from "./ui";

interface QuickAction {
  label: string;
  prompt: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{
    0?: { transcript?: string };
  }>;
}

const DEFAULT_BARS = [18, 34, 24, 52, 38, 64, 42, 28, 56, 44, 30, 48, 32, 22];

function getContextInfo(
  pathname: string,
  stage: keyof typeof STRATEGY_STAGE_META,
): { label: string; quickActions: QuickAction[] } {
  if (pathname === "/") {
    return {
      label: "Dashboard Data",
      quickActions: [
        {
          label: "Analisis performa AI",
          prompt: "Analisis ringkasan data dashboard periode aktif",
        },
      ],
    };
  }
  if (pathname.startsWith("/strategi")) {
    const meta = STRATEGY_STAGE_META[stage];
    return {
      label: `Strategi (${meta.nomor}. ${meta.judul})`,
      quickActions: [
        {
          label: `Bangun ${meta.judul} AI`,
          prompt: `Bangun draf lengkap tahap ${meta.judul} di kanvas strategi`,
        },
      ],
    };
  }
  if (pathname.startsWith("/profil")) {
    return {
      label: "Profil Bisnis",
      quickActions: [
        {
          label: "Lengkapi draf profil",
          prompt: "Lengkapi isian profil bisnis yang masih kosong memakai AI",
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
  if (pathname.startsWith("/persetujuan")) {
    return {
      label: "Persetujuan Brief",
      quickActions: [
        {
          label: "Ringkas kelayakan AI",
          prompt: "Tinjau kelayakan dan risiko diskon brief aktif untuk Owner",
        },
      ],
    };
  }
  if (pathname.startsWith("/tugas")) {
    return {
      label: "Tugas & Chat",
      quickActions: [
        {
          label: "Susun prioritas tugas",
          prompt: "Susun prioritas pengerjaan tugas tim di ruang chat",
        },
      ],
    };
  }
  if (pathname.startsWith("/caption")) {
    return {
      label: "Caption (TOFU)",
      quickActions: [
        {
          label: "Perbaiki ke 10%",
          prompt: "Perbaiki draf caption agar sesuai diskon campaign 10%",
        },
      ],
    };
  }
  if (pathname.startsWith("/penjualan")) {
    return {
      label: "CRM & Penjualan",
      quickActions: [
        {
          label: "Buat draf follow-up",
          prompt: "Susun ulang draf pesan penjualan Dewi sesuai aturan brief",
        },
      ],
    };
  }
  if (pathname.startsWith("/meeting")) {
    return {
      label: "Meeting Tim",
      quickActions: [
        {
          label: "Rangkum notulen",
          prompt: "Rangkum pesan rapat menjadi notulen di kanvas",
        },
      ],
    };
  }
  if (pathname.startsWith("/finance")) {
    return {
      label: "Anggaran & Finance",
      quickActions: [
        {
          label: "Tinjau anggaran",
          prompt:
            "Susun catatan tinjauan anggaran dan batas diskon di kanvas Finance",
        },
      ],
    };
  }
  if (pathname.startsWith("/evaluasi")) {
    return {
      label: "Tautan & Evaluasi",
      quickActions: [
        {
          label: "Ringkas hasil Desember",
          prompt: "Buat ringkasan evaluasi campaign Desember di kanvas",
        },
      ],
    };
  }
  if (pathname.startsWith("/subagent")) {
    return {
      label: "Sub-Agent Kustom",
      quickActions: [
        {
          label: "Saran aturan agent",
          prompt: "Sarankan aturan sub-agent baru untuk tim konten",
        },
      ],
    };
  }
  if (pathname.startsWith("/pengaturan")) {
    return {
      label: "Pengaturan & RAG",
      quickActions: [
        {
          label: "Cek RAG & koneksi AI",
          prompt: "Periksa kesiapan dokumen RAG dan status koneksi kanal iklan perusahaan ini",
        },
      ],
    };
  }
  if (pathname.startsWith("/admin")) {
    return {
      label: "Admin & Langganan",
      quickActions: [
        {
          label: "Ringkas tagihan AI",
          prompt: "Ringkas status langganan dan akun mendekati kedaluwarsa",
        },
      ],
    };
  }
  if (pathname.startsWith("/riwayat")) {
    return {
      label: "Riwayat Aktivitas",
      quickActions: [
        {
          label: "Ringkas jejak aktivitas",
          prompt: "Ringkas audit log aktivitas terbaru",
        },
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
    profile,
    products,
    briefs,
    activeBriefIndex,
    sisaProsesAi,
    activeStrategyStage,
    subAgents,
    activeAgentId,
    setActiveAgentId,
    copilotMessages,
    runCopilotPrompt,
    clearCopilotChat,
  } = useAppState();
  const activeBrief = briefs[activeBriefIndex] ?? briefs[0] ?? null;
  const briefChoices =
    pathname.startsWith("/brief") && activeBrief
      ? buildBriefChoicePrompt(activeBrief, profile, products)
      : null;

  const [prompt, setPrompt] = useState("");
  const [stagedImages, setStagedImages] = useState<CopilotImageAttachment[]>([]);
  const [stagedAudio, setStagedAudio] = useState<CopilotAudioAttachment | null>(
    null,
  );
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [micFallbackOpen, setMicFallbackOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImage, setLightboxImage] =
    useState<CopilotImageAttachment | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [waveBars, setWaveBars] = useState<number[]>(DEFAULT_BARS);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardNextStopRef = useRef(false);
  const recordStartRef = useRef(0);
  const transcriptRef = useRef("");
  const mediaSeqRef = useRef(0);

  const contextInfo = getContextInfo(pathname, activeStrategyStage);
  const activeAgent =
    subAgents.find((a) => a.id === activeAgentId) ?? subAgents[0];

  const stopHardwareHandles = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore stop race */
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopHardwareHandles();
    };
  }, [stopHardwareHandles]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [copilotMessages.length]);

  useEffect(() => {
    const dialog = lightboxRef.current;
    if (!dialog) return;
    if (lightboxImage && !dialog.open) {
      dialog.showModal();
    } else if (!lightboxImage && dialog.open) {
      dialog.close();
    }
  }, [lightboxImage]);

  const addImageFiles = useCallback((files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    setMediaError(null);
    setStagedImages((prev) => {
      const remainingSlots = MAX_IMAGES_PER_MESSAGE - prev.length;
      if (remainingSlots <= 0) {
        setMediaError(`Maksimal ${MAX_IMAGES_PER_MESSAGE} gambar per pesan.`);
        return prev;
      }

      const next = [...prev];
      for (const file of incoming.slice(0, remainingSlots)) {
        const validation = validateImageMeta(file);
        if (!validation.ok) {
          setMediaError(validation.error ?? "Berkas gambar tidak valid.");
          continue;
        }
        mediaSeqRef.current += 1;
        next.push({
          id: `img_${mediaSeqRef.current}`,
          nama: file.name || `gambar-${mediaSeqRef.current}.png`,
          ukuranByte: file.size,
          url: URL.createObjectURL(file),
        });
      }
      if (incoming.length > remainingSlots) {
        setMediaError(
          `Sebagian gambar dilewati. Maksimal ${MAX_IMAGES_PER_MESSAGE} gambar per pesan.`,
        );
      }
      return next;
    });
  }, []);

  function handleImageInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) {
      addImageFiles(event.target.files);
    }
    event.target.value = "";
  }

  function handleAudioInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validation = validateAudioMeta(file);
    if (!validation.ok) {
      setMediaError(validation.error ?? "Berkas suara tidak valid.");
      return;
    }

    setMediaError(null);
    setMicFallbackOpen(false);
    const url = URL.createObjectURL(file);
    mediaSeqRef.current += 1;
    const id = `aud_${mediaSeqRef.current}`;

    const audioEl = new Audio(url);
    audioEl.addEventListener(
      "loadedmetadata",
      () => {
        const dur = Number.isFinite(audioEl.duration)
          ? Math.max(1, Math.round(audioEl.duration))
          : 2;
        setStagedAudio({
          id,
          nama: file.name || "rekaman-suara",
          durasiDetik: dur,
          url,
        });
      },
      { once: true },
    );
    audioEl.addEventListener(
      "error",
      () => {
        setStagedAudio({
          id,
          nama: file.name || "rekaman-suara",
          durasiDetik: 2,
          url,
        });
      },
      { once: true },
    );
  }

  function handleAttachDemoVoice() {
    setMediaError(null);
    setMicFallbackOpen(false);
    mediaSeqRef.current += 1;
    const wavBlob = createDemoVoiceWavBlob(1.4);
    const url = URL.createObjectURL(wavBlob);
    setStagedAudio({
      id: `aud_${mediaSeqRef.current}`,
      nama: "contoh-suara-simulasi.wav",
      durasiDetik: 2,
      url,
      transkrip: "Tolong cek kecocokan promo dengan aturan brief aktif.",
      simulasi: true,
    });
  }

  async function startVoiceRecording() {
    setMediaError(null);
    setMicFallbackOpen(false);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMediaError(
        "Peramban atau perangkat ini tidak mendukung rekam mikrofon langsung.",
      );
      setMicFallbackOpen(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      discardNextStopRef.current = false;
      chunksRef.current = [];
      transcriptRef.current = "";
      setLiveTranscript("");
      setRecordSeconds(0);
      setWaveBars(DEFAULT_BARS);

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const shouldDiscard = discardNextStopRef.current;
        const finalDuration = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000),
        );
        const finalTranscript = transcriptRef.current.trim();
        stopHardwareHandles();
        setIsRecording(false);
        setWaveBars(DEFAULT_BARS);

        if (shouldDiscard || chunksRef.current.length === 0) {
          return;
        }

        const mime = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        mediaSeqRef.current += 1;
        setStagedAudio({
          id: `aud_${mediaSeqRef.current}`,
          nama: `suara-${formatDurationSeconds(finalDuration).replace(":", "-")}.webm`,
          durasiDetik: finalDuration,
          url,
          transkrip: finalTranscript || undefined,
        });
      };

      recorder.start(250);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 400);

      /* Optional live Web Audio waveform feedback */
      if (
        typeof AudioContext !== "undefined" &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        try {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(data);
            const nextBars = Array.from({ length: 14 }, (_, idx) => {
              const raw = data[idx % data.length] ?? 0;
              return Math.max(16, Math.min(100, Math.round((raw / 255) * 100)));
            });
            setWaveBars(nextBars);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        } catch {
          /* fallback static waveform bars if AudioContext blocked */
        }
      }

      /* Optional browser speech-to-text preview */
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const recognition = new SpeechCtor();
          recognition.lang = "id-ID";
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onresult = (event) => {
            const joined = Array.from(event.results)
              .map((res) => res[0]?.transcript ?? "")
              .join(" ")
              .trim();
            transcriptRef.current = joined;
            setLiveTranscript(joined);
          };
          recognition.onerror = () => {
            /* keep audio recording unaffected */
          };
          recognition.start();
          recognitionRef.current = recognition;
        } catch {
          /* browser blocks SpeechRecognition silently */
        }
      }
    } catch {
      stopHardwareHandles();
      setIsRecording(false);
      setMediaError(
        "Akses mikrofon belum tersedia atau ditolak. Anda bisa mengunggah berkas audio atau mencoba audio contoh.",
      );
      setMicFallbackOpen(true);
    }
  }

  function finishVoiceRecording(discard: boolean) {
    discardNextStopRef.current = discard;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    stopHardwareHandles();
    setIsRecording(false);
  }

  function removeStagedImage(id: string) {
    setStagedImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((img) => img.id !== id);
    });
  }

  function removeStagedAudio() {
    if (stagedAudio) {
      URL.revokeObjectURL(stagedAudio.url);
    }
    setStagedAudio(null);
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      event.preventDefault();
      addImageFiles(pastedFiles);
    }
  }

  function handleDragOver(event: DragEvent<HTMLFormElement>) {
    if (event.dataTransfer?.types.includes("Files")) {
      event.preventDefault();
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLFormElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer?.files?.length) {
      addImageFiles(event.dataTransfer.files);
    }
  }

  function sendCurrentMessage() {
    const hasPayload =
      Boolean(prompt.trim()) || stagedImages.length > 0 || Boolean(stagedAudio);
    if (!hasPayload) return;

    runCopilotPrompt(pathname, prompt, {
      gambar: stagedImages.length > 0 ? stagedImages : undefined,
      suara: stagedAudio ?? undefined,
    });
    setPrompt("");
    setStagedImages([]);
    setStagedAudio(null);
    setMediaError(null);
    setMicFallbackOpen(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    sendCurrentMessage();
  }

  const canSend =
    Boolean(prompt.trim()) || stagedImages.length > 0 || Boolean(stagedAudio);

  return (
    <div className="flex h-full flex-col bg-[var(--fk-bg-card)]">
      {/* Header */}
      <div className="border-b border-[var(--fk-border-default)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--fk-green-500)]"
            />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold leading-tight text-[var(--fk-text-primary)]">
                Asisten AI
              </h2>
              <p className="truncate text-[11px] text-[var(--fk-text-secondary)]">
                {companyName}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {copilotMessages.length > 1 ? (
              <button
                type="button"
                onClick={clearCopilotChat}
                aria-label="Bersihkan percakapan AI"
                title="Mulai percakapan baru"
                className="fk-hit-slop fk-interactive inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
              >
                <IconTrash className="h-4 w-4" />
              </button>
            ) : null}
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Asisten AI"
                className="fk-hit-slop fk-interactive inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Agent Selector */}
        <div className="mt-3 flex items-center gap-2">
          <label htmlFor={`${idPrefix}-agent-select`} className="sr-only">
            Pilih sub-agent
          </label>
          <select
            id={`${idPrefix}-agent-select`}
            value={activeAgentId}
            onChange={(event) => setActiveAgentId(event.target.value)}
            className="min-h-[38px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-sm font-medium text-[var(--fk-text-primary)]"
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
            className="fk-interactive inline-flex min-h-[38px] shrink-0 items-center rounded-[10px] border border-[var(--fk-border-default)] px-2.5 text-xs font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
          >
            Atur
          </TransitionLink>
        </div>

        {/* Active Context Awareness Bar */}
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[9px] bg-[var(--fk-bg-secondary)] px-2.5 py-1.5 text-xs">
          <span className="truncate font-medium text-[var(--fk-text-primary)]">
            Konteks: {contextInfo.label}
          </span>
          <span className="shrink-0 text-[11px] text-[var(--fk-text-secondary)]">
            Gambar &amp; Suara
          </span>
        </div>
      </div>

      {/* Chat Stream */}
      <div className="fk-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {copilotMessages.length === 1 ? (
          <div className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
            <p className="font-semibold text-[var(--fk-text-primary)]">
              Aturan {activeAgent.nama}
            </p>
            <p className="mt-1">{activeAgent.aturan}</p>
          </div>
        ) : null}

        {copilotMessages.map((msg) => {
          const isUser = msg.pengirim === "pengguna";
          return (
            <article
              key={msg.id}
              className={`flex flex-col gap-1.5 ${
                isUser ? "items-end" : "items-start"
              }`}
            >
              <div className="flex w-full items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--fk-text-primary)]">
                  {isUser ? "Anda" : msg.agentNama}
                </span>
                <span className="font-numeric text-[11px] text-[var(--fk-text-secondary)]">
                  {msg.waktu}
                </span>
              </div>

              {msg.langkahTool && msg.langkahTool.length > 0 ? (
                <details className="w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 py-1.5 text-xs">
                  <summary className="cursor-pointer font-medium text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]">
                    {msg.langkahTool.length} langkah konteks selesai
                  </summary>
                  <ol className="mt-1.5 space-y-1 border-l-2 border-[var(--fk-border-strong)] pl-3 text-[var(--fk-text-secondary)]">
                    {msg.langkahTool.map((step) => (
                      <li key={step} className="list-decimal">
                        {step}
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}

              <div
                className={`w-full space-y-2.5 rounded-[14px] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--fk-text-primary)] ${
                  isUser
                    ? "rounded-tr-[4px] border border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)]"
                    : "rounded-tl-[4px] bg-[var(--fk-bg-secondary)]"
                }`}
              >
                {msg.gambar && msg.gambar.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {msg.gambar.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setLightboxImage(img)}
                        aria-label={`Perbesar gambar ${img.nama}`}
                        className="group relative overflow-hidden rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-left"
                      >
                        <Image
                          src={img.url}
                          alt={img.nama}
                          width={112}
                          height={96}
                          unoptimized
                          className="h-24 w-28 object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                        />
                        <span className="font-numeric block max-w-[112px] truncate px-2 py-1 text-[10px] text-[var(--fk-text-secondary)]">
                          {img.nama}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {msg.suara ? (
                  <div className="rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--fk-text-primary)]">
                        Pesan suara{msg.suara.simulasi ? " (simulasi)" : ""}
                      </span>
                      <span className="font-numeric text-[var(--fk-text-secondary)]">
                        {formatDurationSeconds(msg.suara.durasiDetik)}
                      </span>
                    </div>
                    <audio
                      controls
                      preload="metadata"
                      src={msg.suara.url}
                      className="h-9 w-full"
                    />
                    {msg.suara.transkrip ? (
                      <p className="mt-1.5 text-xs text-[var(--fk-text-secondary)]">
                        Transkrip: {msg.suara.transkrip}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {msg.teks ? <p className="whitespace-pre-line">{msg.teks}</p> : null}
              </div>
            </article>
          );
        })}
        <div ref={scrollEndRef} />
      </div>

      {/* Multimodal Composer */}
      <form
        onSubmit={handleSubmit}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="border-t border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5"
      >
        {/* Contextual Quick Action Chips (including FR-23 Brief choices) */}
        {(briefChoices || contextInfo.quickActions.length > 0) && !isRecording ? (
          <div className="mb-2.5 space-y-1.5">
            {briefChoices ? (
              <p className="text-[11px] font-medium text-[var(--fk-text-secondary)]">
                {briefChoices.pertanyaan}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1.5">
              {(briefChoices
                ? briefChoices.pilihan.map((opt) => ({
                    label: opt.label,
                    prompt: opt.pesan,
                  }))
                : contextInfo.quickActions
              ).map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => runCopilotPrompt(pathname, action.prompt)}
                  className="fk-interactive min-h-[34px] whitespace-nowrap rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)]"
                >
                  {action.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--fk-text-secondary)]">
              AI hanya menyusun draf dan tidak menyetujui brief atau membalas pelanggan otomatis.
            </p>
          </div>
        ) : null}

        {/* Media Errors & Mic Fallback Controls */}
        {mediaError ? (
          <div
            role="status"
            className="mb-2.5 rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] p-2.5 text-xs text-[var(--fk-red-700)]"
          >
            <p>{mediaError}</p>
            {micFallbackOpen ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="fk-interactive min-h-[32px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
                >
                  Unggah audio
                </button>
                <button
                  type="button"
                  onClick={handleAttachDemoVoice}
                  className="fk-interactive min-h-[32px] rounded-[6px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-subtle)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-card)]"
                >
                  Audio contoh (tanpa mic)
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Hidden File Inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          onChange={handleImageInputChange}
          aria-label="Pilih berkas gambar untuk Asisten AI"
          className="sr-only"
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          onChange={handleAudioInputChange}
          aria-label="Pilih berkas audio untuk Asisten AI"
          className="sr-only"
        />

        {/* Staged Attachments Preview */}
        {stagedImages.length > 0 || stagedAudio ? (
          <div className="mb-2.5 space-y-2">
            {stagedImages.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {stagedImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative overflow-hidden rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                  >
                    <Image
                      src={img.url}
                      alt={img.nama}
                      width={56}
                      height={56}
                      unoptimized
                      className="h-14 w-14 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeStagedImage(img.id)}
                      aria-label={`Hapus gambar ${img.nama}`}
                      className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--fk-toast-bg)] text-white hover:opacity-90"
                    >
                      <IconClose className="h-3 w-3" />
                    </button>
                    <span className="font-numeric block w-14 truncate px-1 py-0.5 text-[10px] text-[var(--fk-text-secondary)]">
                      {formatFileSizeId(img.ukuranByte)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {stagedAudio ? (
              <div className="rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-2.5">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-[var(--fk-text-primary)]">
                    {stagedAudio.nama}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-numeric text-[var(--fk-text-secondary)]">
                      {formatDurationSeconds(stagedAudio.durasiDetik)}
                    </span>
                    <button
                      type="button"
                      onClick={removeStagedAudio}
                      aria-label="Hapus lampiran suara"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
                    >
                      <IconClose className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <audio
                  controls
                  preload="metadata"
                  src={stagedAudio.url}
                  className="h-8 w-full"
                />
                {stagedAudio.transkrip ? (
                  <p className="mt-1 text-[11px] text-[var(--fk-text-secondary)]">
                    Transkrip: {stagedAudio.transkrip}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Active Recording State OR Text + Multimodal Composer */}
        {isRecording ? (
          <div
            role="status"
            aria-live="polite"
            className="fk-frame-outer border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="fk-rec-dot h-2.5 w-2.5 rounded-full bg-[var(--fk-red-600)]"
                />
                <span className="text-xs font-semibold text-[var(--fk-red-700)]">
                  Merekam suara
                </span>
              </div>
              <span className="font-numeric text-xs font-semibold text-[var(--fk-red-700)]">
                {formatDurationSeconds(recordSeconds)}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="my-3 flex h-7 items-center justify-between gap-1 px-1"
            >
              {waveBars.map((height, idx) => (
                <span
                  key={idx}
                  className="w-1.5 rounded-full bg-[var(--fk-red-600)] transition-[height] duration-100"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>

            {liveTranscript ? (
              <p className="mb-2.5 rounded-[8px] bg-[var(--fk-bg-card)] px-2.5 py-1.5 text-xs text-[var(--fk-text-primary)]">
                {liveTranscript}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                className="min-h-[38px] px-3 text-xs"
                onClick={() => finishVoiceRecording(true)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                className="min-h-[38px] px-3 text-xs"
                onClick={() => finishVoiceRecording(false)}
              >
                Selesai rekam
              </Button>
            </div>
          </div>
        ) : (
          <div
            className={`fk-frame-outer border transition-colors ${
              isDragging
                ? "border-dashed border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)]"
                : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] focus-within:border-[var(--fk-blue-600)]"
            }`}
          >
            {isDragging ? (
              <p className="px-2 py-1 text-xs font-medium text-[var(--fk-blue-700)]">
                Lepas gambar di sini untuk melampirkan
              </p>
            ) : null}

            <label htmlFor={`${idPrefix}-input`} className="sr-only">
              Instruksi, gambar, atau pesan suara untuk {activeAgent.nama}
            </label>
            <textarea
              id={`${idPrefix}-input`}
              rows={2}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onPaste={handlePaste}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendCurrentMessage();
                }
              }}
              placeholder={`Tanya ${activeAgent.nama}, tempel gambar, atau rekam suara...`}
              className="w-full resize-none bg-transparent px-2 py-1.5 text-sm text-[var(--fk-text-primary)] outline-none placeholder:text-[var(--fk-text-secondary)]"
            />

            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[var(--fk-border-default)] pt-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="Lampirkan gambar (maksimal 3 berkas)"
                  title="Kirim gambar (atau tempel Ctrl+V)"
                  className="fk-interactive relative inline-flex h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-[9px] px-2 text-xs font-semibold text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
                >
                  <IconImage className="h-[18px] w-[18px]" />
                  <span className="hidden sm:inline">Gambar</span>
                  {stagedImages.length > 0 ? (
                    <span className="font-numeric inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--fk-blue-600)] px-1 text-[10px] font-bold text-white">
                      {stagedImages.length}
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  onClick={() => void startVoiceRecording()}
                  aria-pressed={isRecording}
                  aria-label="Rekam pesan suara"
                  title="Rekam atau lampirkan suara"
                  className="fk-interactive inline-flex h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-[9px] px-2 text-xs font-semibold text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
                >
                  <IconMic className="h-[18px] w-[18px]" />
                  <span className="hidden sm:inline">Suara</span>
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={!canSend}
                className="fk-frame-inner min-h-[34px] px-3 text-xs"
              >
                <IconSend className="h-3.5 w-3.5" />
                <span>Kirim</span>
              </Button>
            </div>
            <p className="font-numeric mt-1 px-2 text-right text-[11px] text-[var(--fk-text-secondary)]">
              Kuota AI: {sisaProsesAi}/40 proses tersisa
            </p>
          </div>
        )}
      </form>

      {/* Lightweight Image Lightbox Dialog */}
      <dialog
        ref={lightboxRef}
        aria-label={lightboxImage ? `Pratinjau ${lightboxImage.nama}` : "Pratinjau gambar"}
        onCancel={(event) => {
          event.preventDefault();
          setLightboxImage(null);
        }}
        onClick={(event) => {
          if (event.target === lightboxRef.current) setLightboxImage(null);
        }}
        className="m-auto max-h-[88svh] w-[min(680px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-4 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
      >
        {lightboxImage ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold">{lightboxImage.nama}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Tutup pratinjau gambar"
                className="fk-hit-slop inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>
            <Image
              src={lightboxImage.url}
              alt={lightboxImage.nama}
              width={640}
              height={480}
              unoptimized
              className="mx-auto max-h-[70svh] w-auto rounded-[12px] object-contain"
            />
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
