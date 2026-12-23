import { request } from "./client";
import type { Account, AccountCreated, AccountPage, AdminActionPage, Me, Overview } from "./types";

/** Who is signed in, and whether they are an admin. Never leaves the page for a locked account:
 *  the blocked page's own header makes this call too. */
export function getMe(): Promise<Me> {
  return request<Me>("/api/me", { cache: "no-store" }, { redirectBlocked: false });
}

const ACCOUNTS = "/api/admin/accounts";

function send<T>(method: "POST" | "PATCH", path: string, body?: object): Promise<T> {
  return request<T>(path, {
    method,
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
}

export function listAccounts(
  params: { q?: string; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<AccountPage> {
  const search = new URLSearchParams();
  const q = params.q?.trim();
  if (q) search.set("q", q);
  if (params.page !== undefined) search.set("page", String(params.page));
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  return request<AccountPage>(`${ACCOUNTS}${search.size ? `?${search}` : ""}`, { signal, cache: "no-store" });
}

export function createAccount(body: { name: string; email: string }) {
  return send<AccountCreated>("POST", ACCOUNTS, body);
}

export function renameAccount(id: string, name: string) {
  return send<Account>("PATCH", `${ACCOUNTS}/${encodeURIComponent(id)}`, { name });
}

export function lockAccount(id: string) {
  return send<Account>("POST", `${ACCOUNTS}/${encodeURIComponent(id)}/lock`);
}

export function unlockAccount(id: string) {
  return send<Account>("POST", `${ACCOUNTS}/${encodeURIComponent(id)}/unlock`);
}

export function resendPasswordEmail(id: string) {
  return send<void>("POST", `${ACCOUNTS}/${encodeURIComponent(id)}/resend-email`);
}

export function getOverview(): Promise<Overview> {
  return request<Overview>("/api/admin/overview", { cache: "no-store" });
}

export function listActions(params: { page: number; limit?: number }, signal?: AbortSignal): Promise<AdminActionPage> {
  const search = new URLSearchParams({ page: String(params.page) });
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  return request<AdminActionPage>(`/api/admin/actions?${search}`, { signal, cache: "no-store" });
}
