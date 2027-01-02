import crypto from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";

export const MAX_RESUME_CHARS = 60_000;
const MAX_STATE_BYTES = 1_048_576;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Catatan lanjutan dititipkan ke klien supaya sesi bisa diteruskan di container lain. Isinya memuat cookie
 * situs, jadi dienkripsi dan dikunci ke session_id: catatan milik orang lain tidak bisa dibuka.
 */
export function createResumeCodec(secret) {
  const key = Buffer.from(crypto.hkdfSync("sha256", secret, "", "flowkestra-browser-resume", 32));

  function encrypt(sessionId, state) {
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(sessionId, "utf8"));
    const body = Buffer.concat([cipher.update(deflateRawSync(JSON.stringify(state))), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
  }

  function seal(sessionId, state) {
    const stamped = { ...state, at: Date.now() };
    const token = encrypt(sessionId, stamped);
    if (token.length <= MAX_RESUME_CHARS) return token;
    // Cookie yang terlalu banyak dilepas. Halamannya tetap bisa dilanjutkan, hanya login situsnya yang hilang.
    const light = encrypt(sessionId, { ...stamped, cookies: [] });
    return light.length <= MAX_RESUME_CHARS ? light : null;
  }

  function open(sessionId, token) {
    if (!token) return null;
    try {
      const raw = Buffer.from(token, "base64url");
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_BYTES), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(Buffer.from(sessionId, "utf8"));
      decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      const body = Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
      const state = JSON.parse(inflateRawSync(body, { maxOutputLength: MAX_STATE_BYTES }).toString("utf8"));
      return Date.now() - state.at <= MAX_AGE_MS ? state : null;
    } catch {
      return null;
    }
  }

  return { seal, open };
}
