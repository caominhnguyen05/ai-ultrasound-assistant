import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { HealthIndicator } from "@/components/layout/health-indicator";

const res = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

const CHECKING = "Đang kiểm tra kết nối… (lần đầu có thể mất đến 1 phút)";

it("shows checking first, then nothing when everything works", async () => {
  const f = vi.fn(() => res(200, { status: "ok", db: "ok", version: "0.1.0" }));
  render(<HealthIndicator baseUrl="https://api.test" fetchImpl={f} />);
  expect(screen.getByText(CHECKING)).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});

it("shows db error", async () => {
  const f = vi.fn(() => res(503, { status: "degraded", db: "error", version: "0.1.0" }));
  render(<HealthIndicator baseUrl="https://api.test" fetchImpl={f} />);
  expect(await screen.findByText("Máy chủ: hoạt động · CSDL: lỗi")).toBeInTheDocument();
});

it("shows unreachable", async () => {
  const f = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
  render(<HealthIndicator baseUrl="https://api.test" fetchImpl={f} />);
  expect(await screen.findByText("Không kết nối được máy chủ")).toBeInTheDocument();
});

it("shows not-configured and never fetches when baseUrl is null", () => {
  const f = vi.fn();
  render(<HealthIndicator baseUrl={null} fetchImpl={f} />);
  expect(screen.getByText("Chưa cấu hình địa chỉ máy chủ")).toBeInTheDocument();
  expect(f).not.toHaveBeenCalled();
});
