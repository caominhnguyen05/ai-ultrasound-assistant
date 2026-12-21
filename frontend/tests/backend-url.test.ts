import { afterEach, expect, it, vi } from "vitest";

import { authDisabled, backendUrl } from "@/lib/auth/backend";

afterEach(() => vi.unstubAllEnvs());

it("builds the backend URL from path segments and query", () => {
  vi.stubEnv("BACKEND_API_URL", "https://api.test/");
  expect(backendUrl(["sessions", "abc", "report"], "?x=1")?.toString()).toBe(
    "https://api.test/api/sessions/abc/report?x=1",
  );
  expect(backendUrl(["health"], "")?.toString()).toBe("https://api.test/api/health");
});

it.each([
  [[".."]],
  ["."],
  [[""]],
  [["a", "..", "b"]],
  [["%2e%2e"]],
  [["a%2Fb"]],
  [["a%5Cb"]],
  [["a/b"]],
  [["a\\b"]],
  [["a:b"]],
  [["@evil.test"]],
  [[]],
])("rejects the unsafe path %j", (segments) => {
  vi.stubEnv("BACKEND_API_URL", "https://api.test");
  expect(backendUrl(Array.isArray(segments) ? segments : [segments], "")).toBeNull();
});

it("returns null when BACKEND_API_URL is unset", () => {
  vi.stubEnv("BACKEND_API_URL", "");
  expect(backendUrl(["health"], "")).toBeNull();
});

it("never changes the host, whatever the segment", () => {
  vi.stubEnv("BACKEND_API_URL", "https://api.test");
  const url = backendUrl(["evil.test", "x y"], "");
  expect(url?.host).toBe("api.test");
});

it("authDisabled is true only outside production", () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "development");
  expect(authDisabled()).toBe(true);
  vi.stubEnv("NODE_ENV", "production");
  expect(authDisabled()).toBe(false);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("AUTH_PROVIDER", "auth0");
  expect(authDisabled()).toBe(false);
  vi.stubEnv("AUTH_PROVIDER", "");
  expect(authDisabled()).toBe(false);
});
