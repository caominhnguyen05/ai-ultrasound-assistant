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
  SessionPage,
  UtteranceOut,
} from "./types";

export class ApiError extends Error {
  constructor(
    public code: string,
    public message_vi: string,
    public status: number,
    public fromServer = true,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

const REQUEST_TIMEOUT_MS = 60_000; // Render free tier can need up to a minute to wake up

const BLOCKED_REASON: Record<string, string> = {
  account_locked: "locked",
  account_not_registered: "unregistered",
};

/** Leaves for the page that says why this account may not use the app. */
export function goToBlockedPage(code: string) {
  // A full navigation, so nothing of the page the doctor was on stays on screen.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/account-blocked?reason=${BLOCKED_REASON[code] ?? "locked"}`);
}

type RequestOptions = {
  /** false: a locked account gets the error only. For calls made from the blocked page itself. */
  redirectBlocked?: boolean;
};

export async function request<T>(
  path: string,
  init: RequestInit = {},
  { redirectBlocked = true }: RequestOptions = {},
): Promise<T> {
  const base = getApiBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const signal = init.signal
    ? AbortSignal.any([controller.signal, init.signal])
    : controller.signal;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { ...init, signal });
  } catch {
    throw new ApiError("network_error", "Không kết nối được máy chủ.", 0, false);
  } finally {
    clearTimeout(timer);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (response.status === 401) {
    // The Auth0 session ended (D89 item 6): sign in again and come back to this page (path only).
    if (typeof window !== "undefined") {
      // Full-page navigation on purpose: /auth/login is served by the Auth0 SDK, not by a Next page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/auth/login?returnTo=${encodeURIComponent(window.location.pathname)}`);
    }
    throw new ApiError("unauthenticated", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401);
  }
  if (!response.ok) {
    const err = body as { code?: unknown; message_vi?: unknown } | undefined;
    if (typeof err?.code === "string" && typeof err?.message_vi === "string") {
      if (redirectBlocked && response.status === 403 && err.code in BLOCKED_REASON && typeof window !== "undefined") {
        goToBlockedPage(err.code);
      }
      throw new ApiError(err.code, err.message_vi, response.status);
    }
    throw new ApiError("http_error", "Máy chủ trả về lỗi. Vui lòng thử lại.", response.status, false);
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

export function listSessions(
  params: { q?: string; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<SessionPage> {
  const search = new URLSearchParams();
  const q = params.q?.trim();
  if (q) search.set("q", q);
  if (params.page !== undefined) search.set("page", String(params.page));
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  return request<SessionPage>(`/api/sessions${search.size ? `?${search}` : ""}`, { signal, cache: "no-store" }).then((page) => {
    if (!Array.isArray(page?.items)) {
      throw new ApiError("session_list_format", "Máy chủ chưa hỗ trợ phân trang lịch sử. Vui lòng thử lại.", 0, false);
    }
    return page;
  });
}

export function deleteSession(id: string): Promise<void> {
  return request<void>(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getSession(id: string): Promise<SessionDetail> {
  return request<SessionDetail>(`/api/sessions/${id}`);
}

export function utteranceAudioUrl(sessionId: string, utteranceId: string): string {
  return `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/utterances/${encodeURIComponent(utteranceId)}/audio`;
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

export function exportDownloadUrl(sessionId: string, exportId: string): string {
  return `${getApiBaseUrl()}/api/sessions/${encodeURIComponent(sessionId)}/exports/${encodeURIComponent(exportId)}`;
}
