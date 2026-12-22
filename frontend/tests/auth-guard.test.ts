import { expect, it } from "vitest";

import { guardDecision, isNavigation } from "@/lib/auth/guard";

it.each([
  ["/auth/login", "pass"],
  ["/auth/callback", "pass"],
  ["/login", "pass"],
  ["/api/health", "pass"],
  ["/_next/static/chunk.js", "pass"],
  ["/favicon.ico", "pass"],
  ["/sessions", "redirect-login"],
  ["/sessions/abc", "redirect-login"],
  ["/", "pass"], // the public landing page (D103)
  ["/landing/console.jpg", "pass"],
  ["/authx", "redirect-login"],
  ["/loginx", "redirect-login"],
  ["/api/health/../sessions", "unauthorized"],
])("logged out %s as a fetch: %s", (path, expected) => {
  expect(guardDecision(path, false, false)).toBe(expected);
});

it("treats a logged-out API fetch as unauthorized but an address-bar navigation as a redirect", () => {
  expect(guardDecision("/api/sessions", false, false)).toBe("unauthorized");
  expect(guardDecision("/api/sessions", false, true)).toBe("redirect-login");
  expect(guardDecision("/api/sessions/s1/exports/e1.docx", false, false)).toBe("unauthorized");
  expect(guardDecision("/api/sessions/s1/exports/e1.docx", false, true)).toBe("redirect-login");
});

it("never blocks a signed-in user", () => {
  for (const p of ["/sessions", "/api/sessions", "/login", "/"]) {
    expect(guardDecision(p, true, true)).toBe("pass");
    expect(guardDecision(p, true, false)).toBe("pass");
  }
});

it("isNavigation is true only for Sec-Fetch-Mode: navigate", () => {
  expect(isNavigation(new Headers({ "sec-fetch-mode": "navigate" }))).toBe(true);
  for (const mode of ["cors", "no-cors", "same-origin", "websocket"]) {
    expect(isNavigation(new Headers({ "sec-fetch-mode": mode }))).toBe(false);
  }
  expect(isNavigation(new Headers())).toBe(false);
});
