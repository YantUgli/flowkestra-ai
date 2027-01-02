import {
  getApiBase,
  getToken,
  notify,
  setToken,
} from "../compat/store.ts";
import { createLiveClient, type LiveClient } from "./client.ts";
import type { AccountInfo, DemoResponse, LiveRole, LiveSession } from "./types.ts";

const SESSION_KEY = "fk_live_session_v1";

const VALID_ROLES: readonly LiveRole[] = [
  "owner",
  "kreatif",
  "marketing",
  "sales",
];

function isValidRole(value: unknown): value is LiveRole {
  return (
    typeof value === "string" &&
    VALID_ROLES.includes(value as LiveRole)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidAccount(value: unknown): value is AccountInfo {
  if (!isRecord(value)) return false;
  return (
    isValidRole(value.peran) &&
    typeof value.nama === "string" &&
    typeof value.token === "string" &&
    value.token.length > 0
  );
}

function isValidSession(value: unknown): value is LiveSession {
  if (!isRecord(value)) return false;
  if (typeof value.baseUrl !== "string" || value.baseUrl.length === 0) {
    return false;
  }
  if (
    !isRecord(value.perusahaan) ||
    typeof value.perusahaan.id !== "string" ||
    value.perusahaan.id.length === 0 ||
    typeof value.perusahaan.nama !== "string"
  ) {
    return false;
  }
  if (!Array.isArray(value.akun) || value.akun.length === 0) return false;
  if (!value.akun.every(isValidAccount)) return false;
  if (!isValidRole(value.peran)) return false;
  return value.akun.some((acc) => acc.peran === value.peran);
}

function writeSession(session: LiveSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function readLiveSession(): LiveSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function tokenForRole(session: LiveSession, role: LiveRole): string | null {
  if (role === "owner" && session.homeToken) return session.homeToken;
  return session.akun.find((acc) => acc.peran === role)?.token ?? null;
}

/** Live only while the app token is the one that belongs to the stored role. */
export function isLiveSession(): boolean {
  const session = readLiveSession();
  if (!session || session.baseUrl !== getApiBase()) return false;
  return getToken() === tokenForRole(session, session.peran);
}

function beginSession(room: DemoResponse, homeToken?: string): LiveSession {
  if (!room.akun.some((acc) => acc.peran === "owner")) {
    throw new Error("Respons ruang campaign tidak memuat akun Owner.");
  }
  const session: LiveSession = {
    baseUrl: getApiBase(),
    perusahaan: room.perusahaan,
    akun: room.akun,
    peran: "owner",
    ...(homeToken ? { homeToken } : {}),
  };
  writeSession(session);
  setToken(homeToken ?? tokenForRole(session, "owner"));
  return session;
}

export async function startLiveSession(): Promise<LiveSession> {
  return beginSession(await createLiveClient({ baseUrl: getApiBase() }).createDemo());
}

/** Opens the campaign room of a workspace that was created by email sign-up. Only its owner may do this. */
export async function openWorkspaceRoom(workspaceId: string): Promise<LiveSession> {
  const current = readLiveSession();
  const homeToken = (isLiveSession() && current?.homeToken) || getToken();
  if (!homeToken) throw new Error("Masuk dulu untuk membuka ruang campaign.");
  const client = createLiveClient({ baseUrl: getApiBase(), token: homeToken });
  return beginSession(await client.openRoom(workspaceId), homeToken);
}

export function setLiveRole(role: LiveRole): void {
  const session = readLiveSession();
  if (!session) {
    throw new Error("Tidak ada sesi ruang campaign yang aktif.");
  }
  const token = tokenForRole(session, role);
  if (!token) {
    throw new Error(`Akun untuk peran ${role} tidak ditemukan.`);
  }
  writeSession({ ...session, peran: role });
  setToken(token);
}

export function clearLiveSession(): void {
  const wasLive = isLiveSession();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  if (wasLive) {
    setToken(null);
    return;
  }
  notify();
}

export function liveClientFor(role: LiveRole): LiveClient {
  const session = readLiveSession();
  if (!session || session.baseUrl !== getApiBase()) {
    throw new Error("Tidak ada sesi ruang demo yang aktif.");
  }
  const account = session.akun.find((acc) => acc.peran === role);
  if (!account) {
    throw new Error(`Akun untuk peran ${role} tidak ditemukan.`);
  }
  return createLiveClient({
    baseUrl: session.baseUrl,
    token: account.token,
  });
}

export function liveClient(): LiveClient {
  const session = readLiveSession();
  if (!session || session.baseUrl !== getApiBase()) {
    throw new Error("Tidak ada sesi ruang demo yang aktif.");
  }
  return liveClientFor(session.peran);
}
