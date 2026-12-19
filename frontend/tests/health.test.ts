import { afterEach, expect, it, vi } from "vitest";

import { fetchHealth } from "@/lib/api/health";
import { getApiBaseUrl } from "@/lib/config";

const res = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllEnvs());

it("maps 200 db ok to ok", async () => {
  const f = vi.fn(() => res(200, { status: "ok", db: "ok", version: "0.1.0" }));
  expect(await fetchHealth("https://api.test", f)).toEqual({ kind: "ok" });
  expect(f).toHaveBeenCalledWith("https://api.test/api/health", expect.anything());
});

it("maps 503 db error to db_error", async () => {
  const f = vi.fn(() => res(503, { status: "degraded", db: "error", version: "0.1.0" }));
  expect(await fetchHealth("https://api.test", f)).toEqual({ kind: "db_error" });
});

it.each([
  ["network error", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["500", () => res(500, { code: "internal_error" })],
  ["non-JSON", () => Promise.resolve(new Response("<html>", { status: 200 }))],
])("maps %s to unreachable", async (_, impl) => {
  expect(await fetchHealth("https://api.test", vi.fn(impl))).toEqual({ kind: "unreachable" });
});

it("maps timeout to unreachable", async () => {
  const hang = vi.fn(
    (_u: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      ),
  );
  expect(await fetchHealth("https://api.test", hang, 20)).toEqual({ kind: "unreachable" });
});

it("getApiBaseUrl strips trailing slash and treats blank as null", () => {
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", " https://api.test/ ");
  expect(getApiBaseUrl()).toBe("https://api.test");
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
  expect(getApiBaseUrl()).toBeNull();
});
