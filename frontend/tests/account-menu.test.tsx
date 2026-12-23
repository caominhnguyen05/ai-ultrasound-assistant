import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AccountMenu } from "@/components/layout/account-menu";
import { getMe } from "@/lib/api/admin";

vi.mock("@/lib/api/admin", () => ({ getMe: vi.fn() }));
const me = vi.mocked(getMe);
beforeEach(() => { me.mockReset().mockResolvedValue({ name: null, email: null, is_admin: false, can_use_sessions: true }); });

afterEach(cleanup);

const open = () => fireEvent.click(screen.getByRole("button", { name: /^Tài khoản của/ }));

it("keeps a long name on one line, with the full name on hover", () => {
  const name = "Nguyễn Thị Phương Thảo Nguyên Hoàng Ngọc Ánh";
  render(<AccountMenu user={{ name, email: "thao@example.com" }} />);
  const label = screen.getByText(name);
  expect(label).toHaveClass("truncate");
  expect(label).toHaveAttribute("title", name);
  open();
  for (const line of screen.getAllByText(name)) expect(line).toHaveClass("truncate");
  expect(screen.getByText("thao@example.com")).toHaveAttribute("title", "thao@example.com");
});

it("shortens an email used as the name, and shows the full email once in the box", () => {
  const email = "doctor-test-s6@ultrasound.test";
  render(<AccountMenu user={{ name: email, nickname: "doctor-test-s6", email }} />);
  expect(screen.getByRole("button", { name: "Tài khoản của doctor-test-s6" })).toHaveTextContent("doctor-test-s6");
  expect(screen.queryByText(email)).not.toBeInTheDocument();
  open();
  expect(screen.getAllByText(email)).toHaveLength(1);
});

it("offers account settings and sign-out", () => {
  render(<AccountMenu user={{ name: "Nguyen Cao Minh" }} />);
  open();
  expect(screen.getByRole("menuitem", { name: "Cài đặt tài khoản" })).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Đăng xuất" })).toHaveAttribute("href", "/auth/logout");
});

it("leads an admin to the admin pages", async () => {
  me.mockResolvedValue({ name: "A", email: "a@x.test", is_admin: true, can_use_sessions: true });
  render(<AccountMenu user={{ name: "Nguyen Cao Minh" }} />);
  open();
  expect(await screen.findByRole("menuitem", { name: "Quản trị" })).toHaveAttribute("href", "/admin");
});

it.each([
  ["a doctor", () => me.mockResolvedValue({ name: "B", email: "b@x.test", is_admin: false, can_use_sessions: true })],
  ["a failed check", () => me.mockRejectedValue(new Error("offline"))],
])("shows no admin entry for %s", async (_label, answer) => {
  answer();
  render(<AccountMenu user={{ name: "Nguyen Cao Minh" }} />);
  open();
  await vi.waitFor(() => expect(me).toHaveBeenCalled());
  await Promise.resolve();
  expect(screen.queryByRole("menuitem", { name: "Quản trị" })).not.toBeInTheDocument();
});
