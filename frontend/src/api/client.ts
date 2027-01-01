import { getApiUrl, type ApiErrorBody, type ApiErrorResponse } from "./config.ts";
import type {
  AssetItem,
  BriefContent,
  BriefResponse,
  BriefStatus,
  CustomerItem,
  CustomerSegment,
  DemoResponse,
  EvaluationResponse,
  Role,
} from "./types.ts";

export interface HealthResponse {
  status: string;
  database: string;
}

export interface MeResponse {
  nama: string;
  peran: Role;
  perusahaan: { id: string; nama: string };
}

export interface ProfileApiProduct {
  nama: string;
  harga_normal: number | null;
}

export interface ProfileApiContent {
  nama: string | null;
  produk: ProfileApiProduct[] | null;
  pembeli_utama: string | null;
  gaya_bahasa: string | null;
  batas_diskon_persen: number | null;
  manfaat_boleh_diklaim: string[] | null;
  kata_terlarang: string[] | null;
  no_wa: string | null;
  url_halaman: string | null;
}

export type ProfileChangesApi = Partial<ProfileApiContent>;

export interface ProfileApiResponse {
  id: string;
  versi: number;
  status: "draf" | "dikonfirmasi";
  isi: ProfileApiContent;
  sumber: Record<string, string>;
  dikonfirmasi_oleh: string | null;
  dikonfirmasi_pada: string | null;
}

export interface BriefSummaryApi {
  id: string;
  versi: number;
  status: BriefStatus;
}

export interface CampaignApiResponse {
  id: string;
  nama: string;
  dibuat_pada: string;
  brief_aktif: BriefResponse | null;
  brief_dikerjakan: BriefResponse | null;
  brief_terakhir: BriefSummaryApi | null;
}

export interface CampaignSummaryApi {
  id: string;
  nama: string;
  dibuat_pada: string;
  brief_terakhir: BriefSummaryApi | null;
}

export interface MessageApiResponse {
  id: string;
  dari: "pengguna" | "ai";
  isi: string;
  dibuat_pada: string;
  pilihan: string[] | null;
}

export interface FindingApiResponse {
  id: string;
  pernyataan: string;
  kutipan: string;
  url: string;
}

export interface LinkApiResponse {
  id: string;
  kode: string;
  kanal: string;
  tujuan: "whatsapp" | "halaman";
  url: string;
  kunjungan: number;
}

export interface LogApiEntry {
  id: number;
  pelaku: { id: string; nama: string; peran: Role } | null;
  aksi: string;
  objek: string;
  objek_id: string;
  isi_diubah: boolean;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
  pada: string;
}

export interface RowProblemApi {
  baris: number;
  masalah: string[];
}

export interface ImportApiResponse {
  baru: number;
  diperbarui: number;
  bermasalah: RowProblemApi[];
}

export interface ProcessStepApi {
  urutan: number;
  nama: string;
  status: string;
  ringkasan: string;
  durasi_ms: number;
}

export interface ProcessApiResponse {
  id: string;
  jenis: string;
  status: string;
  langkah: ProcessStepApi[];
  galat: { kode: string; pesan: string } | null;
  mulai: string;
  selesai: string | null;
}

export interface QueueItemApi {
  id: string;
  jenis: string;
  judul: string;
  status: string;
  alasan: string;
  campaign_id: string | null;
}

export interface MapAssetApi {
  id: string;
  jenis: string;
  status: string;
}

export interface MapTaskApi {
  id: string;
  judul: string;
  peran: string;
  status: string;
}

export interface StageResultApi {
  ukuran: string;
  target: number;
  hasil: number | null;
  status: string;
}

export interface StageCardApi {
  tahap: string;
  status: string;
  alasan: string | null;
  hasil: StageResultApi;
  aset: MapAssetApi[];
  tugas: MapTaskApi[];
  tautan: LinkApiResponse[];
}

export interface TaskApiResponse {
  id: string;
  judul: string;
  rincian: string;
  peran: string;
  tahap: string;
  status: string;
}

export interface WhatsAppLinkApiResponse {
  url: string;
}

export interface AssetApiResponse {
  id: string;
  jenis: "caption" | "pesan";
  brief_id: string;
  brief_versi: number;
  pelanggan: { id: string; nama: string } | null;
  isi: string;
  diskon_persen: number;
  status: AssetItem["status"];
  pelanggaran: AssetItem["pelanggaran"];
}

export interface SseEvent {
  event: string;
  data: string;
}

export interface SseMulaiPayload {
  proses_id?: string;
  jenis?: string;
}

export interface SseLangkahPayload {
  urutan: number;
  nama: string;
  ringkasan: string;
}

export interface SseSelesaiPayload {
  proses_id?: string;
  hasil?: Record<string, unknown>;
}

export interface SseGagalPayload {
  kode: string;
  pesan: string;
}

export function parseSseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export class FlowkestraApiError extends Error {
  readonly status: number;
  readonly kode: string;
  readonly rincian: string[];

  constructor(status: number, body: ApiErrorBody) {
    super(body.pesan);
    this.name = "FlowkestraApiError";
    this.status = status;
    this.kode = body.kode;
    this.rincian = body.rincian;
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  token?: string | null;
  fetchImpl?: typeof fetch;
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!value || typeof value !== "object") return false;
  const err = (value as { error?: unknown }).error;
  if (!err || typeof err !== "object") return false;
  const body = err as Partial<ApiErrorBody>;
  return typeof body.kode === "string" && typeof body.pesan === "string";
}

async function parseError(response: Response): Promise<FlowkestraApiError> {
  try {
    const json: unknown = await response.json();
    if (isApiErrorResponse(json)) {
      return new FlowkestraApiError(response.status, {
        kode: json.error.kode,
        pesan: json.error.pesan,
        rincian: Array.isArray(json.error.rincian) ? json.error.rincian : [],
      });
    }
  } catch {
    /* fallback below when response is not JSON */
  }
  return new FlowkestraApiError(response.status, {
    kode: `HTTP_${response.status}`,
    pesan: `Permintaan gagal dengan status ${response.status}.`,
    rincian: [],
  });
}

function buildHeaders(
  token: string | null | undefined,
  extra?: Record<string, string>,
): Headers {
  const headers = new Headers(extra);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

async function requestJson<T>(
  path: string,
  options: ApiClientOptions & {
    method?: string;
    body?: unknown;
    rawBody?: string;
    contentType?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const fetcher = options.fetchImpl ?? fetch;
  const url = getApiUrl(path, options.baseUrl);
  const contentType =
    options.contentType ??
    (options.rawBody !== undefined ? "text/csv; charset=utf-8" : "application/json");
  const headers = buildHeaders(options.token, { "Content-Type": contentType });

  const response = await fetcher(url, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
    signal: options.signal,
  });

  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as T;
}

export async function parseSseStream(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: SseEvent) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const flushBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length > 0) {
      onEvent({ event: eventName, data: dataLines.join("\n") });
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        if (block.trim()) flushBlock(block);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      flushBlock(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}

async function requestSseStream(
  path: string,
  options: ApiClientOptions & {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    onEvent: (event: SseEvent) => void;
  },
): Promise<void> {
  const fetcher = options.fetchImpl ?? fetch;
  const url = getApiUrl(path, options.baseUrl);
  const extraHeaders: Record<string, string> = { Accept: "text/event-stream" };
  if (options.body !== undefined) {
    extraHeaders["Content-Type"] = "application/json";
  }
  const response = await fetcher(url, {
    method: options.method ?? "POST",
    headers: buildHeaders(options.token, extraHeaders),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  if (!response.body) {
    throw new FlowkestraApiError(500, {
      kode: "STREAM_KOSONG",
      pesan: "Server tidak mengirim aliran progres.",
      rincian: [],
    });
  }
  await parseSseStream(response.body, options.onEvent);
}

export interface StreamCallOptions {
  token?: string | null;
  signal?: AbortSignal;
}

export function createFlowkestraClient(baseOpts: ApiClientOptions = {}) {
  const withToken = (token?: string | null): ApiClientOptions => ({
    ...baseOpts,
    token: token !== undefined ? token : baseOpts.token,
  });

  return {
    health: () => requestJson<HealthResponse>("/api/v1/sehat", baseOpts),
    createDemo: () =>
      requestJson<DemoResponse>("/api/v1/demo", {
        ...baseOpts,
        method: "POST",
      }),
    getMe: (token?: string | null) =>
      requestJson<MeResponse>("/api/v1/saya", withToken(token)),
    getQueue: (token?: string | null) =>
      requestJson<QueueItemApi[]>("/api/v1/antrean", withToken(token)),

    getProfile: (token?: string | null) =>
      requestJson<ProfileApiResponse>("/api/v1/profil", withToken(token)),
    updateProfile: (patch: ProfileChangesApi, token?: string | null) =>
      requestJson<ProfileApiResponse>("/api/v1/profil", {
        ...withToken(token),
        method: "PATCH",
        body: patch,
      }),
    confirmProfile: (token?: string | null) =>
      requestJson<ProfileApiResponse>("/api/v1/profil/konfirmasi", {
        ...withToken(token),
        method: "POST",
      }),
    extractProfileStream: (
      url: string,
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream("/api/v1/profil/ekstrak", {
        ...withToken(options?.token),
        body: { url },
        signal: options?.signal,
        onEvent,
      }),

    listCampaigns: (token?: string | null) =>
      requestJson<CampaignSummaryApi[]>("/api/v1/campaign", withToken(token)),
    createCampaign: (nama?: string, token?: string | null) =>
      requestJson<CampaignApiResponse>("/api/v1/campaign", {
        ...withToken(token),
        method: "POST",
        body: nama ? { nama } : {},
      }),
    getCampaign: (campaignId: string, token?: string | null) =>
      requestJson<CampaignApiResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}`,
        withToken(token),
      ),
    getCampaignMap: (campaignId: string, token?: string | null) =>
      requestJson<StageCardApi[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/peta`,
        withToken(token),
      ),

    createBriefVersion: (campaignId: string, token?: string | null) =>
      requestJson<BriefResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/brief`,
        { ...withToken(token), method: "POST" },
      ),
    getBrief: (briefId: string, token?: string | null) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(briefId)}`,
        withToken(token),
      ),
    updateBrief: (
      briefId: string,
      patch: Partial<BriefContent>,
      token?: string | null,
    ) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(briefId)}`,
        { ...withToken(token), method: "PATCH", body: patch },
      ),
    submitBrief: (briefId: string, token?: string | null) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(briefId)}/ajukan`,
        { ...withToken(token), method: "POST" },
      ),
    decideBrief: (
      briefId: string,
      decision: { keputusan: "setujui" | "revisi" | "tolak"; catatan?: string },
      token?: string | null,
    ) =>
      requestJson<BriefResponse>(
        `/api/v1/brief/${encodeURIComponent(briefId)}/keputusan`,
        { ...withToken(token), method: "POST", body: decision },
      ),

    listTasks: (campaignId: string, token?: string | null) =>
      requestJson<TaskApiResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/tugas`,
        withToken(token),
      ),
    generateTasksFromBriefStream: (
      briefId: string,
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream(
        `/api/v1/brief/${encodeURIComponent(briefId)}/tugas`,
        {
          ...withToken(options?.token),
          signal: options?.signal,
          onEvent,
        },
      ),
    updateTaskStatus: (
      taskId: string,
      status: string,
      token?: string | null,
    ) =>
      requestJson<TaskApiResponse>(
        `/api/v1/tugas/${encodeURIComponent(taskId)}`,
        { ...withToken(token), method: "PATCH", body: { status } },
      ),

    listMessages: (campaignId: string, token?: string | null) =>
      requestJson<MessageApiResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/pesan`,
        withToken(token),
      ),
    sendCampaignMessageStream: (
      campaignId: string,
      isi: string,
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/pesan`,
        {
          ...withToken(options?.token),
          body: { isi },
          signal: options?.signal,
          onEvent,
        },
      ),
    listFindings: (campaignId: string, token?: string | null) =>
      requestJson<FindingApiResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/temuan`,
        withToken(token),
      ),

    listAssets: (campaignId: string, token?: string | null) =>
      requestJson<AssetApiResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/aset`,
        withToken(token),
      ),
    generateCaptionStream: (
      campaignId: string,
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/aset/caption`,
        {
          ...withToken(options?.token),
          signal: options?.signal,
          onEvent,
        },
      ),
    generateSalesMessageStream: (
      campaignId: string,
      pelangganIds: string[],
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/aset/pesan`,
        {
          ...withToken(options?.token),
          body: { pelanggan_id: pelangganIds },
          signal: options?.signal,
          onEvent,
        },
      ),
    updateAsset: (
      assetId: string,
      patch: { isi?: string; diskon_persen?: number },
      token?: string | null,
    ) =>
      requestJson<AssetApiResponse>(
        `/api/v1/aset/${encodeURIComponent(assetId)}`,
        { ...withToken(token), method: "PATCH", body: patch },
      ),
    approveAsset: (assetId: string, token?: string | null) =>
      requestJson<AssetApiResponse>(
        `/api/v1/aset/${encodeURIComponent(assetId)}/setujui`,
        { ...withToken(token), method: "POST" },
      ),
    markAssetUsed: (assetId: string, token?: string | null) =>
      requestJson<AssetApiResponse>(
        `/api/v1/aset/${encodeURIComponent(assetId)}/tandai-dipakai`,
        { ...withToken(token), method: "POST" },
      ),
    createWhatsAppLink: (assetId: string, token?: string | null) =>
      requestJson<WhatsAppLinkApiResponse>(
        `/api/v1/aset/${encodeURIComponent(assetId)}/tautan-wa`,
        { ...withToken(token), method: "POST" },
      ),

    listCustomers: (segmen?: CustomerSegment, token?: string | null) => {
      const query = segmen ? `?segmen=${encodeURIComponent(segmen)}` : "";
      return requestJson<CustomerItem[]>(
        `/api/v1/pelanggan${query}`,
        withToken(token),
      );
    },
    importOrdersCsv: (csvText: string, token?: string | null) =>
      requestJson<ImportApiResponse>("/api/v1/impor/pesanan", {
        ...withToken(token),
        method: "POST",
        rawBody: csvText,
        contentType: "text/csv; charset=utf-8",
      }),

    listLinks: (campaignId: string, token?: string | null) =>
      requestJson<LinkApiResponse[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/tautan`,
        withToken(token),
      ),
    createLink: (
      campaignId: string,
      payload: { kanal: string; tujuan: "whatsapp" | "halaman" },
      token?: string | null,
    ) =>
      requestJson<LinkApiResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/tautan`,
        { ...withToken(token), method: "POST", body: payload },
      ),
    importMetricsCsv: (
      campaignId: string,
      csvText: string,
      token?: string | null,
    ) =>
      requestJson<ImportApiResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/metrik`,
        {
          ...withToken(token),
          method: "POST",
          rawBody: csvText,
          contentType: "text/csv; charset=utf-8",
        },
      ),

    getEvaluation: (campaignId: string, token?: string | null) =>
      requestJson<EvaluationResponse>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/evaluasi`,
        withToken(token),
      ),
    explainEvaluationStream: (
      campaignId: string,
      onEvent: (event: SseEvent) => void,
      options?: StreamCallOptions,
    ) =>
      requestSseStream(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/evaluasi/penjelasan`,
        {
          ...withToken(options?.token),
          signal: options?.signal,
          onEvent,
        },
      ),

    listCampaignLog: (campaignId: string, token?: string | null) =>
      requestJson<LogApiEntry[]>(
        `/api/v1/campaign/${encodeURIComponent(campaignId)}/log`,
        withToken(token),
      ),
    getProcess: (processId: string, token?: string | null) =>
      requestJson<ProcessApiResponse>(
        `/api/v1/proses/${encodeURIComponent(processId)}`,
        withToken(token),
      ),
  };
}
