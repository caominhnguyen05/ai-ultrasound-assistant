import { getApiBaseUrl } from "@/lib/config";

import type {
  ExtractResponse,
  FinalizeRequest,
  FinalizeResponse,
  NewSessionRequest,
  ReportPatch,
  ReportOut,
  InclusionRequest,
  SessionDetail,
  UtteranceOut,
} from "./types";

export class ApiError extends Error {
  constructor(
    public code: string,
    public message_vi: string,
    public status: number,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

const REQUEST_TIMEOUT_MS = 60_000; // Render free tier can need up to a minute to wake up

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = getApiBaseUrl();
  if (base === null) {
    throw new ApiError("config_error", "Chưa cấu hình địa chỉ máy chủ.", 0);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError("network_error", "Không kết nối được máy chủ.", 0);
  } finally {
    clearTimeout(timer);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) {
    const err = body as { code?: unknown; message_vi?: unknown } | undefined;
    if (typeof err?.code === "string" && typeof err?.message_vi === "string") {
      throw new ApiError(err.code, err.message_vi, response.status);
    }
    throw new ApiError("http_error", "Máy chủ trả về lỗi. Vui lòng thử lại.", response.status);
  }
  return body as T;
}

export function createSession(req: NewSessionRequest): Promise<SessionDetail> {
  return request<SessionDetail>("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
}

export function getSession(id: string): Promise<SessionDetail> {
  return request<SessionDetail>(`/api/sessions/${id}`);
}

export function utteranceAudioUrl(sessionId: string, utteranceId: string): string | null {
  const base = getApiBaseUrl();
  if (base === null) return null;
  return `${base}/api/sessions/${encodeURIComponent(sessionId)}/utterances/${encodeURIComponent(utteranceId)}/audio`;
}

export function uploadUtterance(
  sessionId: string,
  seq: number,
  audio: Blob,
): Promise<UtteranceOut> {
  const form = new FormData();
  form.append("seq", String(seq));
  form.append("audio", audio, "recording");
  return request<UtteranceOut>(`/api/sessions/${sessionId}/utterances`, {
    method: "POST",
    body: form,
  });
}

export function runExtraction(sessionId: string): Promise<ExtractResponse> {
  return request<ExtractResponse>(`/api/sessions/${sessionId}/extract`, { method: "POST" });
}

function patch<T>(path: string, body: ReportPatch | InclusionRequest) {
  return request<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function patchReport(id: string, body: ReportPatch) {
  return patch<ReportOut>(`/api/sessions/${id}/report`, body);
}

export function setInclusion(id: string, uid: string, body: InclusionRequest) {
  return patch<SessionDetail>(`/api/sessions/${id}/utterances/${uid}`, body);
}

export function retryAsr(id: string, uid: string) {
  return request<UtteranceOut>(`/api/sessions/${id}/utterances/${uid}/retry`, { method: "POST" });
}

export function finalizeReport(id: string, body: FinalizeRequest) {
  return request<FinalizeResponse>(`/api/sessions/${id}/finalize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function exportDownloadUrl(sessionId: string, exportId: string): string | null {
  const base = getApiBaseUrl();
  if (base === null) return null;
  return `${base}/api/sessions/${encodeURIComponent(sessionId)}/exports/${encodeURIComponent(exportId)}`;
}
