import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { AdminOverview } from "@/components/admin/overview";
import { getOverview } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

vi.mock("@/lib/api/admin", () => ({ getOverview: vi.fn() }));
const get = vi.mocked(getOverview);
const DATA = {
  active_accounts: 5, locked_accounts: 1, utterances_today: 42, daily_cap: 200,
  sessions_30d: 61, exports_30d: 37, asr: { failed: 3, total: 120 }, extraction: { failed: 0, total: 0 },
};
/** The value shown under a label. */
const value = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

beforeEach(() => { get.mockReset(); });

it("shows every number under its label", async () => {
  get.mockResolvedValue(DATA);
  render(<AdminOverview />);
  expect(screen.getByRole("status", { name: "Đang tải số liệu" })).toBeInTheDocument();
  await screen.findByText("Tài khoản hoạt động");
  expect(value("Tài khoản hoạt động")).toBe("5");
  expect(value("Tài khoản đã khóa")).toBe("1");
  expect(value("Lượt ghi âm hôm nay")).toBe("42/200");
  expect(value("Phiên đã tạo")).toBe("61");
  expect(value("Báo cáo đã xuất")).toBe("37");
  expect(value("Lỗi nhận dạng giọng nói")).toBe("2,5% (3/120)");
  expect(value("Lỗi điền báo cáo")).toBe("Chưa có dữ liệu");
  expect(screen.getByText("Số liệu 30 ngày gần nhất, không gồm các phiên đã xóa.")).toBeInTheDocument();
});

it("offers a retry when the numbers fail to load", async () => {
  get.mockRejectedValueOnce(new ApiError("x", "Máy chủ lỗi.", 500));
  get.mockResolvedValue(DATA);
  render(<AdminOverview />);
  expect(await screen.findByText("Máy chủ lỗi.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Phiên đã tạo")).toBeInTheDocument();
});
