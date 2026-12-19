import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ApiError, createSession, runExtraction, uploadUtterance } from "@/lib/api/client";

const BASE = "http://api.test";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
});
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
