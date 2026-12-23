import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AdminGate } from "@/components/admin/admin-gate";
import { getMe } from "@/lib/api/admin";
import { ApiError, goToBlockedPage } from "@/lib/api/client";

vi.mock("@/lib/api/admin", () => ({ getMe: vi.fn() }));
vi.mock("@/lib/api/client", async (original) => ({
  ...await original<typeof import("@/lib/api/client")>(),
  goToBlockedPage: vi.fn(),
}));
const path = vi.hoisted(() => ({ value: "/admin" }));
vi.mock("next/navigation", async (original) => ({
  ...await original<typeof import("next/navigation")>(),
  usePathname: () => path.value,
}));

const me = vi.mocked(getMe);
const show = () => render(<AdminGate><p>Nội dung quản trị</p></AdminGate>);

beforeEach(() => {
  path.value = "/admin";
  me.mockReset();
  vi.mocked(goToBlockedPage).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it("shows the pages to an admin, after a loading state", async () => {
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: true });
  show();
  expect(screen.getByRole("status", { name: "Đang kiểm tra quyền quản trị" })).toBeInTheDocument();
  expect(screen.queryByText("Nội dung quản trị")).not.toBeInTheDocument();
  expect(await screen.findByText("Nội dung quản trị")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1, name: "Tài khoản" })).toBeInTheDocument();
});

it("shows a doctor the ordinary 404 page", async () => {
  me.mockResolvedValue({ name: "B", email: "b@x.test", is_admin: false, can_use_sessions: true });
  show();
  expect(await screen.findByText("Không tìm thấy trang")).toBeInTheDocument();
  expect(screen.queryByText("Nội dung quản trị")).not.toBeInTheDocument();
});

it("sends a locked account to the blocked page", async () => {
  me.mockRejectedValue(new ApiError("account_locked", "Khóa", 403));
  show();
  await vi.waitFor(() => expect(goToBlockedPage).toHaveBeenCalledWith("account_locked"));
  expect(screen.queryByText("Nội dung quản trị")).not.toBeInTheDocument();
});

it("offers a retry when the check fails", async () => {
  me.mockRejectedValueOnce(new ApiError("network_error", "Không kết nối được máy chủ.", 0, false));
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: true });
  show();
  expect(await screen.findByText("Không kết nối được máy chủ.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Nội dung quản trị")).toBeInTheDocument();
});

it("lists the pages in the sidebar, marks the current one and names it in the heading", async () => {
  path.value = "/admin/overview";
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: true });
  show();
  const nav = await screen.findByRole("navigation", { name: "Các trang quản trị" });
  const links = within(nav).getAllByRole("link");
  expect(links.map((l) => [l.textContent, l.getAttribute("href"), l.getAttribute("aria-current")])).toEqual([
    ["Tài khoản", "/admin", null],
    ["Tổng quan", "/admin/overview", "page"],
    ["Nhật ký", "/admin/actions", null],
  ]);
  expect(screen.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeInTheDocument();
});

it("opens the admin's account from the end of the sidebar and signs out there", async () => {
  me.mockResolvedValue({ name: "Trần Quản Trị", email: "qt@x.test", is_admin: true, can_use_sessions: false });
  show();
  const trigger = await screen.findByRole("button", { name: "Tài khoản của Trần Quản Trị" });
  expect(trigger).toHaveTextContent("Trần Quản Trị");
  expect(trigger).toHaveTextContent("qt@x.test");
  const nav = screen.getByRole("navigation", { name: "Các trang quản trị" });
  expect(nav.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();

  fireEvent.click(trigger);
  const menu = await screen.findByRole("menu");
  expect(menu).toHaveTextContent("Trần Quản Trị");
  expect(menu).toHaveTextContent("qt@x.test");
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Đăng xuất"]);
  expect(within(menu).getByRole("menuitem", { name: "Đăng xuất" })).toHaveAttribute("href", "/auth/logout");
});

it("opens the sidebar as a panel on a phone and closes it after a page is chosen", async () => {
  vi.stubGlobal("innerWidth", 390);
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: true });
  show();
  const toggle = await screen.findByRole("button", { name: "Ẩn hoặc hiện thanh bên" });
  expect(screen.queryByRole("navigation", { name: "Các trang quản trị" })).not.toBeInTheDocument();
  fireEvent.click(toggle);
  const panel = await screen.findByRole("dialog", { name: "Quản trị" });
  const link = within(panel).getByRole("link", { name: "Nhật ký" });
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("holds the brand and the toggle inside the sidebar, above the pages", async () => {
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: false });
  show();
  const brand = await screen.findByRole("link", { name: "Trợ lý báo cáo siêu âm tim" });
  const sidebar = brand.closest<HTMLElement>("[data-slot=sidebar-container]")!;
  expect(brand.querySelector("[data-slot=brand-logo]")).not.toBeNull();
  expect(within(sidebar).getByRole("button", { name: "Đóng thanh bên" })).toBeInTheDocument();
  expect(within(sidebar).getByRole("button", { name: "Tài khoản của A" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Mở thanh bên" })).not.toBeInTheDocument();
});

it("turns the logo of a closed sidebar into the button that opens it", async () => {
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: false });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Đóng thanh bên" }));
  const open = screen.getByRole("button", { name: "Mở thanh bên" });
  expect(open.querySelector("[data-slot=brand-logo]")).not.toBeNull();
  expect(screen.queryByRole("button", { name: "Đóng thanh bên" })).not.toBeInTheDocument();
  fireEvent.click(open);
  expect(screen.getByRole("button", { name: "Đóng thanh bên" })).toBeInTheDocument();
});

