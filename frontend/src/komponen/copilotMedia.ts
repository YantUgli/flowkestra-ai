export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGES_PER_MESSAGE = 3;

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatFileSizeId(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1).replace(".", ",")} MB`;
}

export function validateImageMeta(file: {
  type: string;
  size: number;
}): { ok: boolean; error?: string } {
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    return {
      ok: false,
      error: "Format gambar harus PNG, JPG, WebP, atau GIF.",
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Ukuran gambar maksimal 5 MB per berkas.",
    };
  }
  return { ok: true };
}

export function validateAudioMeta(file: {
  type: string;
  size: number;
}): { ok: boolean; error?: string } {
  const lower = file.type.toLowerCase();
  if (!lower.startsWith("audio/") && lower !== "video/webm") {
    return {
      ok: false,
      error: "Berkas suara harus berformat audio (MP3, WAV, M4A, OGG, atau WebM).",
    };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      error: "Ukuran rekaman suara maksimal 10 MB.",
    };
  }
  return { ok: true };
}

/**
 * Generates a small valid PCM WAV tone Blob in memory for fallback previews when
 * no physical microphone is available or permitted.
 */
export function createDemoVoiceWavBlob(durationSeconds = 1.4): Blob {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.sin((Math.PI * i) / numSamples);
    const freq = t < 0.7 ? 523.25 : 659.25;
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.14 * envelope;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}
