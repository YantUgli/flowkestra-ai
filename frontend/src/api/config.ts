export interface ApiErrorBody {
  kode: string;
  pesan: string;
  rincian: string[];
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}

const DEFAULT_API_BASE_URL = "http://localhost:8000";

export function normalizeApiBaseUrl(raw?: string): string {
  const value = (raw ?? "").trim() || DEFAULT_API_BASE_URL;
  return value.replace(/\/+$/, "");
}

export function getApiUrl(path: string, baseUrl?: string): string {
  const base = normalizeApiBaseUrl(baseUrl ?? process.env.NEXT_PUBLIC_API_URL);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
