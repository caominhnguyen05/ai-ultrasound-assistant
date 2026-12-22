import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { getSession, redirect } = vi.hoisted(() => ({
  getSession: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT:${to}`);
  }),
}));
vi.mock("@/lib/auth/auth0", () => ({ auth0: { getSession } }));
vi.mock("next/navigation", () => ({ redirect, usePathname: () => "/login" }));

import LoginPage from "@/app/login/page";
import { SignedInRedirect } from "@/components/auth/signed-in-redirect";
import { AuthHeader } from "@/components/layout/auth-header";

beforeEach(() => vi.stubEnv("AUTH_PROVIDER", "auth0"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("shows the title, the sentence and one sign-in link to Auth0", () => {
  render(<LoginPage />);
  expect(screen.getByRole("heading", { name: "Trợ lý báo cáo siêu âm tim" })).toBeInTheDocument();
  expect(screen.getByText("Đăng nhập để sử dụng ứng dụng.")).toBeInTheDocument();
  const links = screen.getAllByRole("link", { name: "Đăng nhập" });
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute("href", "/auth/login?returnTo=/sessions");
});

it("sends a signed-in user to the history", async () => {
  getSession.mockResolvedValue({ user: {} });
  await expect(SignedInRedirect()).rejects.toThrow("REDIRECT:/sessions");
});

it("leaves a logged-out visitor on the login screen", async () => {
  getSession.mockResolvedValue(null);
  expect(await SignedInRedirect()).toBeNull();
  expect(redirect).not.toHaveBeenCalled();
});

it("AuthHeader shows sign-in when logged out and the Auth0 profile when logged in", async () => {
  getSession.mockResolvedValue(null);
  const out = render(await AuthHeader());
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeInTheDocument();
  out.unmount();
  getSession.mockResolvedValue({ user: { name: "Nguyen Cao Minh", email: "minhnc@example.com" } });
  render(await AuthHeader());
  fireEvent.click(screen.getByRole("button", { name: "Tài khoản của Nguyen Cao Minh" }));
  expect(screen.getByText("minhnc@example.com")).toBeInTheDocument();
});

it("AuthHeader does not read a session when auth is disabled", async () => {
  vi.stubEnv("AUTH_PROVIDER", "disabled");
  vi.stubEnv("NODE_ENV", "development");
  render(await AuthHeader());
  expect(getSession).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Đăng xuất" })).not.toBeInTheDocument();
});

it("the Auth0 client never exposes the access token to the browser", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("lib/auth/auth0.ts", "utf8");
  expect(src).toMatch(/enableAccessTokenEndpoint:\s*false/);
  expect(src).not.toMatch(/offline_access/);
});
