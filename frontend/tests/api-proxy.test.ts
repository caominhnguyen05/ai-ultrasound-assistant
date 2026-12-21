// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { getSession, getAccessToken } = vi.hoisted(() => ({ getSession: vi.fn(), getAccessToken: vi.fn() }));
vi.mock("@/lib/auth/auth0", () => ({ auth0: { getSession, getAccessToken } }));

import { DELETE, GET, HEAD, PATCH, POST, maxDuration } from "@/app/api/[...path]/route";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("BACKEND_API_URL", "https://api.test");
  vi.stubEnv("AUTH_PROVIDER", "auth0");
  vi.stubGlobal("fetch", fetchMock);
  getSession.mockResolvedValue({ user: {} });
  getAccessToken.mockResolvedValue({ token: "abc" });
  fetchMock.mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) });
const req = (path: string, init: RequestInit & { duplex?: string } = {}) =>
  new NextRequest(`https://app.test${path}`, init as ConstructorParameters<typeof NextRequest>[1]);
const sent = () => fetchMock.mock.calls[0] as [URL | string, RequestInit & { headers: Headers }];

it("allows a request up to 300 s", () => {
  expect(maxDuration).toBe(300);
});

it("forwards method, path, query and body with the bearer token", async () => {
  const res = await POST(
    req("/api/sessions?x=1", { method: "POST", body: '{"a":1}', headers: { "content-type": "application/json" } }),
    ctx(["sessions"]),
  );
  expect(res.status).toBe(200);
  const [url, init] = sent();
  expect(String(url)).toBe("https://api.test/api/sessions?x=1");
  expect(init.method).toBe("POST");
  const h = new Headers(init.headers);
  expect(h.get("authorization")).toBe("Bearer abc");
  expect(h.get("content-type")).toBe("application/json");
  expect(init.redirect).toBe("manual");
  expect(init.body).toBeTruthy();
});

it("does not forward cookies, the browser's authorization or host", async () => {
  await GET(
    req("/api/sessions", { headers: { cookie: "appSession=secret", authorization: "Bearer browser", host: "evil.test", range: "bytes=0-9", accept: "audio/*" } }),
    ctx(["sessions"]),
  );
  const h = new Headers(sent()[1].headers);
  expect(h.get("cookie")).toBeNull();
  expect(h.get("authorization")).toBe("Bearer abc");
  expect(h.get("host")).toBeNull();
  expect(h.get("range")).toBe("bytes=0-9");
  expect(h.get("accept")).toBe("audio/*");
});

it("keeps a multipart body intact with its boundary", async () => {
  const form = new FormData();
  form.append("seq", "1");
  form.append("audio", new Blob(["xyz"]), "recording");
  const incoming = new Request("https://app.test/api/s", { method: "POST", body: form });
  const ct = incoming.headers.get("content-type")!;
  const bytes = await incoming.clone().text();
  await POST(
    new NextRequest("https://app.test/api/sessions/1/utterances", { method: "POST", body: bytes, headers: { "content-type": ct } }),
    ctx(["sessions", "1", "utterances"]),
  );
  const [, init] = sent();
  expect(new Headers(init.headers).get("content-type")).toBe(ct);
  expect(await new Response(init.body as BodyInit).text()).toBe(bytes);
});

it("returns selected backend headers and drops set-cookie", async () => {
  fetchMock.mockResolvedValue(
    new Response("data", {
      status: 206,
      headers: {
        "content-type": "audio/webm",
        "content-range": "bytes 0-3/10",
        "accept-ranges": "bytes",
        "content-disposition": 'attachment; filename="a.docx"',
        "cache-control": "no-store",
        "set-cookie": "evil=1",
        "x-secret": "no",
      },
    }),
  );
  const res = await GET(req("/api/x"), ctx(["x"]));
  expect(res.status).toBe(206);
  expect(res.headers.get("content-range")).toBe("bytes 0-3/10");
  expect(res.headers.get("accept-ranges")).toBe("bytes");
  expect(res.headers.get("content-disposition")).toContain("a.docx");
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("set-cookie")).toBeNull();
  expect(res.headers.get("x-secret")).toBeNull();
  expect(await res.text()).toBe("data");
});

it("returns a redirect to S3 unchanged without following it", async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { location: "https://s3.test/a?sig=1" } }));
  const res = await GET(req("/api/audio"), ctx(["audio"]));
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("https://s3.test/a?sig=1");
});

it("answers 401 without a session and does not call the backend", async () => {
  getSession.mockResolvedValue(null);
  const res = await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ code: "unauthenticated", message_vi: "Cần đăng nhập." });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("answers 401 when the access token cannot be obtained", async () => {
  getAccessToken.mockRejectedValue(new Error("expired"));
  const res = await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(res.status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("forwards /api/health without a session or token", async () => {
  getSession.mockResolvedValue(null);
  const res = await GET(req("/api/health"), ctx(["health"]));
  expect(res.status).toBe(200);
  expect(new Headers(sent()[1].headers).get("authorization")).toBeNull();
  expect(getAccessToken).not.toHaveBeenCalled();
});

it("sends no token when auth is disabled outside production", async () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "development");
  getSession.mockResolvedValue(null);
  await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(getAccessToken).not.toHaveBeenCalled();
  expect(new Headers(sent()[1].headers).get("authorization")).toBeNull();
});

it("ignores AUTH_PROVIDER=disabled in production", async () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "production");
  getSession.mockResolvedValue(null);
  const res = await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(res.status).toBe(401);
});

it("answers 502 when the backend is unreachable", async () => {
  fetchMock.mockRejectedValue(new TypeError("fetch failed"));
  const res = await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ code: "backend_unreachable", message_vi: "Không kết nối được máy chủ." });
});

it("never reaches another host for an unsafe path", async () => {
  const res = await GET(req("/api/x"), ctx(["..", "evil"]));
  expect(res.status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("exports the remaining methods", async () => {
  await DELETE(req("/api/sessions/1", { method: "DELETE" }), ctx(["sessions", "1"]));
  await PATCH(req("/api/sessions/1/report", { method: "PATCH", body: "{}" }), ctx(["sessions", "1", "report"]));
  await HEAD(req("/api/sessions/1", { method: "HEAD" }), ctx(["sessions", "1"]));
  expect(fetchMock.mock.calls.map((c) => c[1].method)).toEqual(["DELETE", "PATCH", "HEAD"]);
});

it("drops content-length when the backend body was compressed in transit", async () => {
  fetchMock.mockResolvedValue(
    new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": "20", "content-encoding": "gzip" } }),
  );
  const res = await GET(req("/api/sessions"), ctx(["sessions"]));
  expect(res.headers.get("content-length")).toBeNull();
  expect(res.headers.get("content-encoding")).toBeNull();
});
