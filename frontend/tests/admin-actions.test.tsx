import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { ActionLog } from "@/components/admin/action-log";
import { listActions } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { AdminAction } from "@/lib/api/types";

vi.mock("@/lib/api/admin", () => ({ listActions: vi.fn() }));
const list = vi.mocked(listActions);
const row = (id: string, action: AdminAction["action"], actor_name: string | null = "Quản Trị"): AdminAction => ({
  id, action, actor_name, created_at: "2026-12-20T01:05:00Z", account_name: `BS. ${id}`, account_email: `${id}@x.test`,
});
const page = (items: AdminAction[], total = items.length) => ({ items, total, page: 1, limit: 15 });

beforeEach(() => { list.mockReset(); });

it("names each action, who did it, to whom and when", async () => {
  list.mockResolvedValue(page([
    row("a", "create"), row("b", "rename"), row("c", "resend_email"), row("d", "lock"), row("e", "unlock", null),
  ]));
  render(<ActionLog />);
  expect(screen.getByRole("status", { name: "Đang tải nhật ký" })).toBeInTheDocument();
  await screen.findByText("BS. a");
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((r) => within(r).getAllByRole("cell")[2].textContent)).toEqual(
    ["Tạo tài khoản", "Sửa tên", "Gửi lại email", "Khóa", "Mở khóa"]);
  const first = within(rows[0]).getAllByRole("cell").map((c) => c.textContent);
  expect(first).toEqual(["20/12/2026 08:05", "Quản Trị", "Tạo tài khoản", "BS. a", "a@x.test"]);
  expect(within(rows[4]).getByText("Quản trị viên cục bộ")).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
    ["Thời gian", "Quản trị viên", "Thao tác", "Tài khoản", "Email"]);
});

it("pages through the log", async () => {
  list.mockResolvedValue(page([row("a", "lock")], 21));
  render(<ActionLog />);
  await screen.findByText("BS. a");
  expect(screen.getByText("Hiển thị 1–15 trên 21 thao tác")).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("navigation", { name: "Phân trang nhật ký" })).getByRole("button", { name: "Trang 2" }));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ page: 2, limit: 15 }, expect.any(AbortSignal)));
});

it("says when the log is empty", async () => {
  list.mockResolvedValue(page([]));
  render(<ActionLog />);
  expect(await screen.findByText("Chưa có thao tác nào.")).toBeInTheDocument();
});

it("offers a retry when the log fails to load", async () => {
  list.mockRejectedValueOnce(new ApiError("x", "Máy chủ lỗi.", 500));
  list.mockResolvedValue(page([row("a", "lock")]));
  render(<ActionLog />);
  expect(await screen.findByText("Máy chủ lỗi.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("BS. a")).toBeInTheDocument();
});
