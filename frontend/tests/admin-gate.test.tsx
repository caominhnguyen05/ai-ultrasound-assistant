import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { AdminGate } from "@/components/admin/admin-gate";
import { AdminTabs } from "@/components/admin/admin-tabs";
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

beforeEach(() => { me.mockReset(); vi.mocked(goToBlockedPage).mockReset(); });

it("shows the pages to an admin, after a loading state", async () => {
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true });
  show();
  expect(screen.getByRole("status", { name: "Đang kiểm tra quyền quản trị" })).toBeInTheDocument();
  expect(screen.queryByText("Nội dung quản trị")).not.toBeInTheDocument();
  expect(await screen.findByText("Nội dung quản trị")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1, name: "Quản trị" })).toBeInTheDocument();
});

it("shows a doctor the ordinary 404 page", async () => {
  me.mockResolvedValue({ name: "B", email: "b@x.test", is_admin: false });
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
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true });
  show();
  expect(await screen.findByText("Không kết nối được máy chủ.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Nội dung quản trị")).toBeInTheDocument();
});

it("marks the current tab", () => {
  path.value = "/admin/overview";
  render(<AdminTabs />);
  const links = screen.getAllByRole("link");
  expect(links.map((l) => [l.textContent, l.getAttribute("href"), l.getAttribute("aria-current")])).toEqual([
    ["Tài khoản", "/admin", null],
    ["Tổng quan", "/admin/overview", "page"],
    ["Nhật ký", "/admin/actions", null],
  ]);
});
