import { afterEach, expect, it, vi } from "vitest";

import { getMe } from "@/lib/api/admin";
import { ApiError, createSession, runExtraction, uploadUtterance } from "@/lib/api/client";

const BASE = ""; // same origin (D89)

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

it("createSession posts JSON and returns the parsed body", async () => {
  const fetchMock = vi.fn().mockResolvedValue(json({ id: "abc" }, 201));
  vi.stubGlobal("fetch", fetchMock);
  const req = { patient_name: "A", patient_code: "1", synthetic_confirmed: true };
  const result = await createSession(req);
  expect(result).toEqual({ id: "abc" });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${BASE}/api/sessions`);
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body)).toEqual(req);
  expect(init.headers["Content-Type"]).toBe("application/json");
});

it("turns an error body into ApiError", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      json({ code: "session_not_found", message_vi: "Không tìm thấy phiên." }, 404),
    ),
  );
  const err = await runExtraction("x").catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err).toMatchObject({
    code: "session_not_found",
    message_vi: "Không tìm thấy phiên.",
    status: 404,
  });
});

it("maps a network failure to network_error", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
  const err = await runExtraction("x").catch((e) => e);
  expect(err).toMatchObject({
    code: "network_error",
    message_vi: "Không kết nối được máy chủ.",
    status: 0,
  });
});

it("maps a non-JSON error response to a generic ApiError", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })));
  const err = await runExtraction("x").catch((e) => e);
  expect(err).toMatchObject({ code: "http_error", status: 502 });
});

it("uploadUtterance sends FormData and no manual Content-Type", async () => {
  const fetchMock = vi.fn().mockResolvedValue(json({ id: "u1", seq: 3 }, 201));
  vi.stubGlobal("fetch", fetchMock);
  await uploadUtterance("s1", 3, new Blob(["a"], { type: "audio/webm" }));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${BASE}/api/sessions/s1/utterances`);
  expect(init.body).toBeInstanceOf(FormData);
  expect(init.body.get("seq")).toBe("3");
  expect(init.body.get("audio")).toBeInstanceOf(Blob);
  expect(init.headers?.["Content-Type"]).toBeUndefined();
});

it("finalizeReport posts the request and maps a 409 to ApiError", async () => {
  const { finalizeReport } = await import("@/lib/api/client");
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(json({ export: { id: "e1" }, report: { version: 3 } }))
    .mockResolvedValueOnce(json({ code: "stale_version", message_vi: "Báo cáo đã cập nhật." }, 409));
  vi.stubGlobal("fetch", fetchMock);
  const body = { expected_version: 3, blank_fields_acknowledged: true };
  expect(await finalizeReport("s1", body)).toMatchObject({ export: { id: "e1" } });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${BASE}/api/sessions/s1/finalize`);
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body)).toEqual(body);
  expect(await finalizeReport("s1", body).catch((e) => e)).toMatchObject({
    code: "stale_version", status: 409,
  });
});

it("exportDownloadUrl encodes ids and is relative to the same origin", async () => {
  const { exportDownloadUrl } = await import("@/lib/api/client");
  expect(exportDownloadUrl("s 1", "e/1")).toBe(`${BASE}/api/sessions/s%201/exports/e%2F1`);
});


it("encodes the query, forwards cancellation and deletes a session with no response body", async () => {
  const { listSessions, deleteSession } = await import("@/lib/api/client");
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(json({ items: [], total: 0, page: 2, limit: 20 }))
    .mockResolvedValueOnce(json({ items: [], total: 0, page: 1, limit: 20 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(json({ code: "delete_storage_failed", message_vi: "Lỗi lưu trữ." }, 502));
  vi.stubGlobal("fetch", fetchMock);
  const controller = new AbortController();
  await listSessions({ q: "  Đặng ", page: 2 }, controller.signal);
  expect(fetchMock.mock.calls[0][0]).toBe(BASE + "/api/sessions?q=%C4%90%E1%BA%B7ng&page=2");
  controller.abort();
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  await listSessions({ q: "  " });
  expect(fetchMock.mock.calls[1][0]).toBe(BASE + "/api/sessions");
  await expect(deleteSession("a/b")).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenNthCalledWith(3, BASE + "/api/sessions/a%2Fb", expect.objectContaining({ method: "DELETE" }));
  await expect(deleteSession("a/b")).rejects.toMatchObject({ status: 502, code: "delete_storage_failed" });
});

it("a 401 becomes an expired-session error and sends the browser to login with the current path", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/sessions/s 1", search: "?secret=1", assign });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ code: "unauthenticated", message_vi: "Cần đăng nhập." }, 401)));
  await expect(runExtraction("s1")).rejects.toMatchObject({
    code: "unauthenticated",
    message_vi: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    status: 401,
  });
  expect(assign).toHaveBeenCalledTimes(1);
  expect(assign).toHaveBeenCalledWith("/auth/login?returnTo=%2Fsessions%2Fs%201");
});

it("a 401 without a JSON body is still an expired session", async () => {
  vi.stubGlobal("location", { pathname: "/sessions", assign: vi.fn() });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 401 })));
  await expect(runExtraction("s1")).rejects.toMatchObject({ code: "unauthenticated" });
});

it.each([403, 500])("a %i does not redirect to login", async (status) => {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/sessions", assign });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ code: "x", message_vi: "y" }, status)));
  await expect(runExtraction("s1")).rejects.toMatchObject({ status });
  expect(assign).not.toHaveBeenCalled();
});

function stubLocation() {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/sessions", assign });
  return assign;
}

it.each([
  ["account_locked", "/account-blocked?reason=locked"],
  ["account_not_registered", "/account-blocked?reason=unregistered"],
])("%s leads to the blocked page", async (code, target) => {
  const assign = stubLocation();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ code, message_vi: "m" }, 403)));
  await expect(runExtraction("s1")).rejects.toMatchObject({ code, status: 403 });
  expect(assign).toHaveBeenCalledExactlyOnceWith(target);
});

it("another 403 stays on the page", async () => {
  const assign = stubLocation();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ code: "admin_required", message_vi: "m" }, 403)));
  await expect(runExtraction("s1")).rejects.toMatchObject({ code: "admin_required" });
  expect(assign).not.toHaveBeenCalled();
});

it("getMe never leaves the page: the blocked page's own header calls it", async () => {
  const assign = stubLocation();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ code: "account_locked", message_vi: "m" }, 403)));
  await expect(getMe()).rejects.toMatchObject({ code: "account_locked" });
  expect(assign).not.toHaveBeenCalled();
});
