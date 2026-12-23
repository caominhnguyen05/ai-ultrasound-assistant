import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const pathname = vi.fn(() => "/");
vi.mock("next/navigation", () => ({ usePathname: () => pathname() }));

import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";

beforeEach(() => pathname.mockReturnValue("/"));

it("the logo and title lead to the landing page", () => {
  render(<AppHeader />);
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toHaveAttribute("href", "/");
});

it("shows no synthetic-data label in the header", () => {
  render(<AppHeader />);
  expect(screen.queryByText("Dữ liệu giả lập")).toBeNull();
});

it("offers a new session from a workspace, and hides the duplicate on both session pages", () => {
  pathname.mockReturnValue("/sessions/abc");
  const { unmount } = render(<AppHeader />);
  expect(screen.getByRole("link", { name: "Phiên mới" })).toHaveAttribute("href", "/sessions/new");
  unmount();
  pathname.mockReturnValue("/sessions/new");
  const next = render(<AppHeader />);
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
  next.unmount();
  pathname.mockReturnValue("/sessions");
  render(<AppHeader />);
  expect(screen.queryByRole("link", { name: "Lịch sử phiên" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
});

it.each(["/sessions/abc", "/sessions/new"])("links back to the history page from %s", (path) => {
  pathname.mockReturnValue(path);
  render(<AppHeader auth="in" />);
  expect(screen.getByRole("link", { name: "Lịch sử phiên" })).toHaveAttribute("href", "/sessions");
});

it("stays at the top while scrolling, above page content", () => {
  render(<AppHeader />);
  const header = screen.getByRole("banner");
  expect(header.className.split(" ")).toEqual(expect.arrayContaining(["sticky", "top-0", "z-30", "h-14"]));
});

it("header and pages share one container", () => {
  const { container } = render(<AppHeader />);
  const page = render(<PageContainer>x</PageContainer>).container.firstElementChild!;
  const shell = container.querySelector("[data-slot=page-container]")!;
  const classes = page.className.split(" ");
  expect(classes).toEqual(expect.arrayContaining(["mx-auto", "max-w-7xl", "px-4", "sm:px-6", "lg:px-8"]));
  expect(shell.className.split(" ")).toEqual(expect.arrayContaining(classes));
});

it("logged out: only the brand and the sign-in link", () => {
  render(<AppHeader auth="out" />);
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute("href", "/auth/login?returnTo=/sessions");
  expect(screen.queryByRole("link", { name: "Lịch sử phiên" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng xuất" })).not.toBeInTheDocument();
});

it("logged in: the header shows the profile menu alongside the new-session link", () => {
  pathname.mockReturnValue("/sessions/abc");
  render(<AppHeader auth="in" user={{ name: "Nguyen Cao Minh", email: "minhnc@example.com" }} />);
  expect(screen.getByRole("link", { name: "Phiên mới" })).toBeInTheDocument();
  const accountButton = screen.getByRole("button", { name: "Tài khoản của Nguyen Cao Minh" });
  expect(accountButton).toHaveTextContent("Nguyen Cao Minh");
  expect(accountButton).toHaveTextContent("M");
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
  fireEvent.click(accountButton);
  expect(screen.getByText("minhnc@example.com")).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Cài đặt tài khoản" })).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Đăng xuất" })).toHaveAttribute("href", "/auth/logout");
});

it("uses the Auth0 nickname when the profile has no name", () => {
  render(<AppHeader auth="in" user={{ nickname: "minhn", email: "minhn@example.com" }} />);
  const accountButton = screen.getByRole("button", { name: "Tài khoản của minhn" });
  expect(accountButton).toHaveTextContent("M");
});

it("without login (local development) there is no sign-in or sign-out link", () => {
  render(<AppHeader auth="off" />);
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng xuất" })).not.toBeInTheDocument();
});

it("while the session is read, shows the brand only", () => {
  render(<AppHeader auth="pending" />);
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Lịch sử phiên" })).not.toBeInTheDocument();
});

it("shows the brand logo without changing the link's name", () => {
  render(<AppHeader />);
  const home = screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" });
  expect(home.querySelector("[data-slot=brand-logo]")).not.toBeNull();
});

it.each(["/admin", "/sessions/abc"])("gives an admin no way to sessions from %s", (path) => {
  pathname.mockReturnValue(path);
  render(<AppHeader auth="in" admin />);
  expect(screen.queryByRole("link", { name: "Lịch sử phiên" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
});

it.each([["in", true], ["off", false], ["pending", false]] as const)(
  "leaves the admin pages to their sidebar (auth %s)", (auth, admin) => {
    pathname.mockReturnValue("/admin/overview");
    render(<AppHeader auth={auth} admin={admin} />);
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
  });

it("keeps the header for a doctor who opens an admin address", () => {
  pathname.mockReturnValue("/admin");
  render(<AppHeader auth="in" />);
  expect(screen.getByRole("banner")).toBeInTheDocument();
});

