// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { middleware, getSession } = vi.hoisted(() => ({ middleware: vi.fn(), getSession: vi.fn() }));
vi.mock("@/lib/auth/auth0", () => ({ auth0: { middleware, getSession } }));

import { proxy } from "@/proxy";

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`https://app.test${path}`, { headers });

beforeEach(() => {
  vi.stubEnv("AUTH_PROVIDER", "auth0");
  middleware.mockResolvedValue(NextResponse.next());
  getSession.mockResolvedValue(null);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("with auth disabled it never calls Auth0 and lets everything through", async () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "development");
  const res = await proxy(req("/sessions"));
  expect(res.status).toBe(200);
  expect(middleware).not.toHaveBeenCalled();
  expect(getSession).not.toHaveBeenCalled();
});

it("redirects a logged-out page visit to /login", async () => {
  const res = await proxy(req("/sessions/abc"));
  expect(res.status).toBe(307);
  expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
});

it("a logged-out fetch to the API gets 401 JSON, an address-bar visit goes to /login", async () => {
  const fetched = await proxy(req("/api/sessions", { "sec-fetch-mode": "cors" }));
  expect(fetched.status).toBe(401);
  expect(await fetched.json()).toEqual({ code: "unauthenticated", message_vi: "Cần đăng nhập." });
  const visited = await proxy(req("/api/sessions", { "sec-fetch-mode": "navigate" }));
  expect(new URL(visited.headers.get("location")!).pathname).toBe("/login");
});

it("serves /auth/* through the Auth0 SDK without a session check", async () => {
  await proxy(req("/auth/login"));
  expect(middleware).toHaveBeenCalledTimes(1);
  expect(getSession).not.toHaveBeenCalled();
});

it("passes a signed-in request through", async () => {
  getSession.mockResolvedValue({ user: {} });
  expect((await proxy(req("/sessions"))).status).toBe(200);
});

const signedInWith = (permissions?: string[]) => ({
  user: {},
  tokenSet: { accessToken: `h.${Buffer.from(JSON.stringify({ permissions })).toString("base64url")}.s` },
});

it.each(["/sessions", "/sessions/new", "/sessions/abc"])("sends an admin from %s to the admin pages", async (path) => {
  getSession.mockResolvedValue(signedInWith(["manage:accounts"]));
  const res = await proxy(req(path));
  expect(res.status).toBe(307);
  expect(new URL(res.headers.get("location")!).pathname).toBe("/admin");
});

it("leaves a doctor on the session pages, and an admin on the admin pages", async () => {
  getSession.mockResolvedValue(signedInWith([]));
  expect((await proxy(req("/sessions"))).status).toBe(200);
  getSession.mockResolvedValue({ user: {}, tokenSet: { accessToken: "not-a-token" } });
  expect((await proxy(req("/sessions"))).status).toBe(200);
  getSession.mockResolvedValue(signedInWith(["manage:accounts"]));
  expect((await proxy(req("/admin"))).status).toBe(200);
});
