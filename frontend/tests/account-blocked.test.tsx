import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import AccountBlockedPage from "@/app/account-blocked/page";

const search = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", async (original) => ({
  ...await original<typeof import("next/navigation")>(),
  useSearchParams: () => new URLSearchParams(search.value),
}));

const LOCKED = "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.";
const UNREGISTERED = "Tài khoản chưa được cấp quyền sử dụng. Vui lòng liên hệ quản trị viên.";

it.each([
  ["reason=locked", LOCKED],
  ["reason=unregistered", UNREGISTERED],
  ["reason=other", LOCKED],
  ["", LOCKED],
])("explains %s and offers sign-out", async (query, message) => {
  search.value = query;
  render(<AccountBlockedPage />);
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Đăng xuất" })).toHaveAttribute("href", "/auth/logout");
});
