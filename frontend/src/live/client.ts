import type {
  AssetChanges,
  AssetResponse,
  CustomerResponse,
  EvaluationResponse,
  ImportResponse,
  LinkResponse,
  LogEntry,
  StageCard,
  TaskResponse,
  BriefChanges,
  BriefResponse,
  CampaignResponse,
  CampaignSummary,
  DecisionRequest,
  DemoResponse,
  ErrorBody,
  FindingResponse,
  MeResponse,
  MessageResponse,
  ProcessResponse,
  ProfileChanges,
  ProfileResponse,
  QueueItem,
} from "./types.ts";

const NETWORK_ERROR_MESSAGE = "Tidak bisa terhubung ke server Flowkestra.";
const STREAM_INTERRUPTED_MESSAGE = "Sambungan terputus sebelum proses selesai.";

export type LiveStreamEvent =
  | { event: "mulai"; data: { proses_id: string; jenis: string } }
  | {
      event: "langkah";
      data: { urutan: number; nama: string; ringkasan: string; status: string };
    }
  | {
      event: "selesai";
      // Task/message streams return a list and use null proses_id when reusing saved rows.
      data: { proses_id: string | null; hasil: Record<string, unknown> | unknown[] };
    }
  | { event: "gagal"; data: { kode: string; pesan: string } };

export class LiveApiError extends Error {
  readonly status: number;
  readonly kode: string;
  readonly pesan: string;
  readonly rincian: string[];

  constructor(
    status: number,
    kode: string,
    pesan: string,
    rincian: string[] = [],
  ) {
    super(pesan);
    this.name = "LiveApiError";
    this.status = status;
    this.kode = kode;
    this.pesan = pesan;
    this.rincian = rincian;
  }
}

export interface LiveClientOptions {
  baseUrl: string;
  token?: string | null;
  fetchImpl?: typeof fetch;
}

export interface LiveClient {
  createDemo(): Promise<DemoResponse>;
  getMe(): Promise<MeResponse>;
  getProfile(): Promise<ProfileResponse | null>;
  updateProfile(changes: ProfileChanges): Promise<ProfileResponse>;
  confirmProfile(): Promise<ProfileResponse>;
  extractProfile(
    url: string,
    onEvent: (event: LiveStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  listCampaigns(): Promise<CampaignSummary[]>;
  createCampaign(nama?: string): Promise<CampaignResponse>;
  getCampaign(id: string): Promise<CampaignResponse>;
  listMessages(campaignId: string): Promise<MessageResponse[]>;
  sendMessage(
    campaignId: string,
    isi: string,
    onEvent: (event: LiveStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  listFindings(campaignId: string): Promise<FindingResponse[]>;
  getBrief(id: string): Promise<BriefResponse>;
  updateBrief(id: string, changes: BriefChanges): Promise<BriefResponse>;
  submitBrief(id: string): Promise<BriefResponse>;
  decideBrief(id: string, decision: DecisionRequest): Promise<BriefResponse>;
  createBriefVersion(campaignId: string): Promise<BriefResponse>;
  getQueue(): Promise<QueueItem[]>;
  getProcess(id: string): Promise<ProcessResponse>;
  openRoom(workspaceId: string): Promise<DemoResponse>;
  getMap(campaignId: string): Promise<StageCard[]>;
  listTasks(campaignId: string): Promise<TaskResponse[]>;
  createTasks(briefId: string, onEvent: (event: LiveStreamEvent) => void, signal?: AbortSignal): Promise<void>;
  setTaskStatus(id: string, status: TaskResponse["status"]): Promise<TaskResponse>;
  listAssets(campaignId: string): Promise<AssetResponse[]>;
  createCaption(campaignId: string, onEvent: (event: LiveStreamEvent) => void, signal?: AbortSignal): Promise<void>;
  createSalesMessages(
    campaignId: string,
    customerIds: string[],
    onEvent: (event: LiveStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  updateAsset(id: string, changes: AssetChanges): Promise<AssetResponse>;
  approveAsset(id: string): Promise<AssetResponse>;
  markAssetUsed(id: string): Promise<AssetResponse>;
  getWhatsAppLink(id: string): Promise<{ url: string }>;
  listLinks(campaignId: string): Promise<LinkResponse[]>;
  createLink(campaignId: string, kanal: string, tujuan: LinkResponse["tujuan"]): Promise<LinkResponse>;
  publicLink(kode: string): string;
  listCustomers(): Promise<CustomerResponse[]>;
  importOrders(csv: Blob): Promise<ImportResponse>;
  importReach(campaignId: string, csv: Blob): Promise<ImportResponse>;
  getEvaluation(campaignId: string): Promise<EvaluationResponse>;
  explainEvaluation(campaignId: string, onEvent: (event: LiveStreamEvent) => void, signal?: AbortSignal): Promise<void>;
  listLog(campaignId: string): Promise<LogEntry[]>;
  getMyPhone(workspaceId: string): Promise<string | null>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (!isRecord(value)) return false;
  return (
    typeof value.kode === "string" &&
    typeof value.pesan === "string" &&
    (value.rincian === undefined ||
      (Array.isArray(value.rincian) &&
        value.rincian.every((item) => typeof item === "string")))
  );
}

function parseErrorPayload(status: number, text: string): LiveApiError {
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (isRecord(parsed) && isErrorBody(parsed.error)) {
        return new LiveApiError(
          status,
          parsed.error.kode,
          parsed.error.pesan,
          Array.isArray(parsed.error.rincian) ? parsed.error.rincian : [],
        );
      }
    } catch {
      // Fall through to generic HTTP error.
    }
  }
  return new LiveApiError(
    status,
    `HTTP_${status}`,
    `Permintaan gagal (${status}).`,
    [],
  );
}

function toNetworkError(err: unknown): never {
  if (err instanceof LiveApiError) throw err;
  if (err instanceof Error && err.name === "AbortError") throw err;
  throw new LiveApiError(0, "JARINGAN", NETWORK_ERROR_MESSAGE, []);
}

function toTypedStreamEvent(
  eventName: string,
  rawData: string,
): LiveStreamEvent | null {
  if (!eventName || !rawData) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  if (
    eventName === "mulai" &&
    typeof parsed.proses_id === "string" &&
    typeof parsed.jenis === "string"
  ) {
    return {
      event: "mulai",
      data: { proses_id: parsed.proses_id, jenis: parsed.jenis },
    };
  }
  if (
    eventName === "langkah" &&
    typeof parsed.urutan === "number" &&
    typeof parsed.nama === "string" &&
    typeof parsed.ringkasan === "string" &&
    typeof parsed.status === "string"
  ) {
    return {
      event: "langkah",
      data: {
        urutan: parsed.urutan,
        nama: parsed.nama,
        ringkasan: parsed.ringkasan,
        status: parsed.status,
      },
    };
  }
  if (
    eventName === "selesai" &&
    (typeof parsed.proses_id === "string" || parsed.proses_id === null) &&
    (isRecord(parsed.hasil) || Array.isArray(parsed.hasil))
  ) {
    return {
      event: "selesai",
      data: { proses_id: parsed.proses_id, hasil: parsed.hasil },
    };
  }
  if (
    eventName === "gagal" &&
    typeof parsed.kode === "string" &&
    typeof parsed.pesan === "string"
  ) {
    return {
      event: "gagal",
      data: { kode: parsed.kode, pesan: parsed.pesan },
    };
  }
  return null;
}

export async function parseSseStream(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: LiveStreamEvent) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  let lineBuffer = "";
  let currentEvent = "";
  let dataLines: string[] = [];

  const flushEvent = () => {
    if (currentEvent || dataLines.length > 0) {
      const typed = toTypedStreamEvent(currentEvent, dataLines.join("\n"));
      if (typed) onEvent(typed);
    }
    currentEvent = "";
    dataLines = [];
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") {
      flushEvent();
      return;
    }
    if (line.startsWith(":")) return;
    if (line.startsWith("event:")) {
      currentEvent = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).replace(/^ /, ""));
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      lineBuffer += decoder.decode(value, { stream: true });
      let newlineIdx = lineBuffer.indexOf("\n");
      while (newlineIdx >= 0) {
        const line = lineBuffer.slice(0, newlineIdx);
        lineBuffer = lineBuffer.slice(newlineIdx + 1);
        processLine(line);
        newlineIdx = lineBuffer.indexOf("\n");
      }
    }
    lineBuffer += decoder.decode();
    if (lineBuffer.length > 0) {
      processLine(lineBuffer);
    }
    flushEvent();
  } finally {
    reader.releaseLock();
  }
}

const campaignPath = (id: string) => `/api/v1/campaign/${encodeURIComponent(id)}`;
const assetPath = (id: string) => `/api/v1/aset/${encodeURIComponent(id)}`;

export function createLiveClient(options: LiveClientOptions): LiveClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const token = options.token ?? null;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const buildHeaders = (
    extra: Record<string, string>,
    auth: boolean,
  ): Record<string, string> => {
    const headers: Record<string, string> = { ...extra };
    if (auth && token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const requestJson = async <T>(
    path: string,
    init: { method?: string; body?: unknown; csv?: Blob; auth?: boolean } = {},
  ): Promise<T> => {
    const { method = "GET", body, csv, auth = true } = init;
    const headers = buildHeaders(
      csv ? { "Content-Type": "text/csv" } : body !== undefined ? { "Content-Type": "application/json" } : {},
      auth,
    );
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        body: csv ?? (body !== undefined ? JSON.stringify(body) : undefined),
      });
    } catch (err) {
      toNetworkError(err);
    }

    const text = await res.text();
    if (!res.ok) {
      throw parseErrorPayload(res.status, text);
    }
    return JSON.parse(text) as T;
  };

  const requestSse = async (
    path: string,
    body: unknown,
    onEvent: (event: LiveStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> => {
    const headers = buildHeaders(
      {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      true,
    );
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      toNetworkError(err);
    }

    if (!res.ok) {
      const text = await res.text();
      throw parseErrorPayload(res.status, text);
    }
    if (!res.body) {
      throw new LiveApiError(0, "ALIRAN_TERPUTUS", STREAM_INTERRUPTED_MESSAGE, []);
    }

    let finished = false;
    let streamFailure: LiveApiError | null = null;
    try {
      await parseSseStream(res.body, (event) => {
        onEvent(event);
        if (event.event === "selesai") {
          finished = true;
        } else if (event.event === "gagal") {
          streamFailure = new LiveApiError(
            res.status,
            event.data.kode,
            event.data.pesan,
            [],
          );
        }
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      // A dropped connection rejects the reader. The checks below report it unless a final event already arrived.
    }

    if (streamFailure) {
      throw streamFailure;
    }
    if (!finished) {
      throw new LiveApiError(0, "ALIRAN_TERPUTUS", STREAM_INTERRUPTED_MESSAGE, []);
    }
  };

  return {
    createDemo: () =>
      requestJson<DemoResponse>("/api/v1/demo", {
        method: "POST",
        auth: false,
      }),
    getMe: () => requestJson<MeResponse>("/api/v1/saya"),
    getProfile: async () => {
      try {
        return await requestJson<ProfileResponse>("/api/v1/profil");
      } catch (err) {
        if (
          err instanceof LiveApiError &&
          err.status === 404 &&
          err.kode === "PROFIL_TIDAK_DITEMUKAN"
        ) {
          return null;
        }
        throw err;
      }
    },
    updateProfile: (changes) =>
      requestJson<ProfileResponse>("/api/v1/profil", {
        method: "PATCH",
        body: changes,
      }),
    confirmProfile: () =>
      requestJson<ProfileResponse>("/api/v1/profil/konfirmasi", {
        method: "POST",
      }),
    extractProfile: (url, onEvent, signal) =>
      requestSse("/api/v1/profil/ekstrak", { url }, onEvent, signal),
    listCampaigns: () => requestJson<CampaignSummary[]>("/api/v1/campaign"),
    createCampaign: (nama) =>
      requestJson<CampaignResponse>("/api/v1/campaign", {
        method: "POST",
        body: nama !== undefined ? { nama } : {},
      }),
    getCampaign: (id) =>
      requestJson<CampaignResponse>(
        `/api/v1/campaign/${encodeURIComponent(id)}`,
      ),
    listMessages: (campaignId) =>
      requestJson<MessageResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/pesan`,
      ),
    sendMessage: (campaignId, isi, onEvent, signal) =>
      requestSse(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/pesan`,
        { isi },
        onEvent,
        signal,
      ),
    listFindings: (campaignId) =>
      requestJson<FindingResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/temuan`,
      ),
    getBrief: (id) =>
      requestJson<BriefResponse>(`/api/v1/brief/${encodeURIComponent(id)}`),
    updateBrief: (id, changes) =>
      requestJson<BriefResponse>(`/api/v1/brief/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: changes,
      }),
    submitBrief: (id) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(id)}/ajukan`,
        { method: "POST" },
      ),
    decideBrief: (id, decision) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(id)}/keputusan`,
        { method: "POST", body: decision },
      ),
    createBriefVersion: (campaignId) =>
      requestJson<BriefResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/brief`,
        { method: "POST" },
      ),
    getQueue: () => requestJson<QueueItem[]>("/api/v1/antrean"),
    getProcess: (id) =>
      requestJson<ProcessResponse>(`/api/v1/proses/${encodeURIComponent(id)}`),
    openRoom: (id) =>
      requestJson<DemoResponse>(`/api/v1/workspaces/${encodeURIComponent(id)}/ruang-campaign`, { method: "POST" }),
    getMap: (id) => requestJson<StageCard[]>(`${campaignPath(id)}/peta`),
    listTasks: (id) => requestJson<TaskResponse[]>(`${campaignPath(id)}/tugas`),
    createTasks: (briefId, onEvent, signal) =>
      requestSse(`/api/v1/brief/${encodeURIComponent(briefId)}/tugas`, {}, onEvent, signal),
    setTaskStatus: (id, status) =>
      requestJson<TaskResponse>(`/api/v1/tugas/${encodeURIComponent(id)}`, { method: "PATCH", body: { status } }),
    listAssets: (id) => requestJson<AssetResponse[]>(`${campaignPath(id)}/aset`),
    createCaption: (id, onEvent, signal) => requestSse(`${campaignPath(id)}/aset/caption`, {}, onEvent, signal),
    createSalesMessages: (id, customerIds, onEvent, signal) =>
      requestSse(`${campaignPath(id)}/aset/pesan`, { pelanggan_id: customerIds }, onEvent, signal),
    updateAsset: (id, changes) => requestJson<AssetResponse>(assetPath(id), { method: "PATCH", body: changes }),
    approveAsset: (id) => requestJson<AssetResponse>(`${assetPath(id)}/setujui`, { method: "POST" }),
    markAssetUsed: (id) => requestJson<AssetResponse>(`${assetPath(id)}/tandai-dipakai`, { method: "POST" }),
    getWhatsAppLink: (id) => requestJson<{ url: string }>(`${assetPath(id)}/tautan-wa`, { method: "POST" }),
    listLinks: (id) => requestJson<LinkResponse[]>(`${campaignPath(id)}/tautan`),
    createLink: (id, kanal, tujuan) =>
      requestJson<LinkResponse>(`${campaignPath(id)}/tautan`, { method: "POST", body: { kanal, tujuan } }),
    // The short address records the visit first. `url` in the response is only where it leads.
    publicLink: (kode) => `${baseUrl}/t/${encodeURIComponent(kode)}`,
    listCustomers: () => requestJson<CustomerResponse[]>("/api/v1/pelanggan"),
    importOrders: (csv) => requestJson<ImportResponse>("/api/v1/impor/pesanan", { method: "POST", csv }),
    importReach: (id, csv) => requestJson<ImportResponse>(`${campaignPath(id)}/metrik`, { method: "POST", csv }),
    getEvaluation: (id) => requestJson<EvaluationResponse>(`${campaignPath(id)}/evaluasi`),
    explainEvaluation: (id, onEvent, signal) =>
      requestSse(`${campaignPath(id)}/evaluasi/penjelasan`, {}, onEvent, signal),
    listLog: (id) => requestJson<LogEntry[]>(`${campaignPath(id)}/log`),
    getMyPhone: async (workspaceId) => {
      const data = await requestJson<{
        members?: { user_id?: unknown; phone_number?: unknown }[];
        my_user_id?: unknown;
      }>(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/members`);
      if (!Array.isArray(data.members) || typeof data.my_user_id !== "string") {
        return null;
      }
      const me = data.members.find((member) => member.user_id === data.my_user_id);
      if (!me || typeof me.phone_number !== "string") {
        return null;
      }
      const trimmed = me.phone_number.trim();
      return trimmed === "" ? null : trimmed;
    },
  };
}
