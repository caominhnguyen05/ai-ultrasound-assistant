import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const pathname = vi.fn(() => "/");
vi.mock("next/navigation", () => ({ usePathname: () => pathname() }));

import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";

beforeEach(() => pathname.mockReturnValue("/"));

it("links the exact title to the home page", () => {
  render(<AppHeader />);
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toHaveAttribute("href", "/sessions");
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
  expect(screen.queryByRole("link", { name: "Lịch sử" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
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
  expect(screen.queryByRole("link", { name: "Lịch sử" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Phiên mới" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng xuất" })).not.toBeInTheDocument();
});

it("logged in: the buttons plus a sign-out link", () => {
  pathname.mockReturnValue("/sessions/abc");
  render(<AppHeader auth="in" />);
  expect(screen.queryByRole("link", { name: "Lịch sử" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Phiên mới" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Đăng xuất" })).toHaveAttribute("href", "/auth/logout");
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
});

it("without login (local development) there is no sign-in or sign-out link", () => {
  render(<AppHeader auth="off" />);
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng xuất" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Lịch sử" })).not.toBeInTheDocument();
});

it("while the session is read, shows the brand only", () => {
  render(<AppHeader auth="pending" />);
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đăng nhập" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Lịch sử" })).not.toBeInTheDocument();
});

it("shows the brand logo without changing the link's name", () => {
  render(<AppHeader />);
  const home = screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" });
  expect(home.querySelector("[data-slot=brand-logo]")).not.toBeNull();
});
