import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountsTable } from "@/components/admin/accounts-table";
import {
  createAccount, listAccounts, lockAccount, renameAccount, resendPasswordEmail, unlockAccount,
} from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { Account, AccountPage } from "@/lib/api/types";

vi.mock("@/lib/api/admin", () => ({
  listAccounts: vi.fn(), createAccount: vi.fn(), renameAccount: vi.fn(),
  lockAccount: vi.fn(), unlockAccount: vi.fn(), resendPasswordEmail: vi.fn(),
}));

const list = vi.mocked(listAccounts);
const create = vi.mocked(createAccount);
const AN: Account = {
  id: "a1", name: "BS. An", email: "an@x.test", status: "active", created_at: "2026-12-01T00:00:00Z",
  last_login_at: "2026-12-20T01:05:00Z", session_count: 24, is_self: false,
};
const BINH: Account = { ...AN, id: "b1", name: "BS. Bình", email: "binh@x.test", status: "locked", last_login_at: null, session_count: 8 };
const ME: Account = { ...AN, id: "m1", name: "Quản Trị", email: "me@x.test", is_self: true };
const page = (items: Account[] = [AN, BINH, ME], total = items.length, number = 1): AccountPage =>
  ({ items, total, page: number, limit: 15 });

beforeEach(() => {
  vi.resetAllMocks();
  list.mockResolvedValue(page());
});

async function show() {
  render(<AccountsTable />);
  await screen.findByText("BS. An");
}
async function choose(name: string, item: string) {
  fireEvent.click(screen.getByRole("button", { name: `Thao tác với ${name}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}
async function openCreate() {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Họ và tên"), { target: { value: "BS. Chi" } });
  fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: "chi@x.test" } });
  return dialog;
}
const submit = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole("button", { name: "Tạo tài khoản" }));

it("lists each doctor with status, last sign-in and session count", async () => {
  render(<AccountsTable />);
  expect(screen.getByRole("status", { name: "Đang tải danh sách tài khoản" })).toBeInTheDocument();
  const row = (await screen.findByText("BS. An")).closest("tr")!;
  for (const value of ["an@x.test", "Hoạt động", "20/12/2026 08:05", "24"]) {
    expect(within(row).getByText(value)).toBeInTheDocument();
  }
  const locked = screen.getByText("BS. Bình").closest("tr")!;
  expect(within(locked).getByText("Đã khóa")).toBeInTheDocument();
  expect(within(locked).getByText("Chưa đăng nhập")).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
    ["Bác sĩ", "Email", "Trạng thái", "Đăng nhập cuối", "Số phiên", "Thao tác"]);
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});

it("pages through 21 accounts", async () => {
  list.mockResolvedValue(page([AN], 21));
  await show();
  expect(screen.getByRole("navigation", { name: "Phân trang tài khoản" })).toBeInTheDocument();
  expect(screen.getByText("Hiển thị 1–15 trên 21 tài khoản")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Trang 2" }));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ q: "", page: 2, limit: 15 }, expect.any(AbortSignal)));
});

it("searches after a pause and says when nothing matches", async () => {
  await show();
  list.mockResolvedValue(page([]));
  fireEvent.change(screen.getByRole("textbox", { name: "Tìm tài khoản" }), { target: { value: " zz " } });
  expect(list).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("Không tìm thấy tài khoản phù hợp.")).toBeInTheDocument();
  expect(list).toHaveBeenLastCalledWith({ q: "zz", page: 1, limit: 15 }, expect.any(AbortSignal));
});

it("offers a retry when the list fails", async () => {
  list.mockRejectedValueOnce(new ApiError("x", "Máy chủ lỗi.", 500));
  render(<AccountsTable />);
  expect(await screen.findByText("Máy chủ lỗi.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("BS. An")).toBeInTheDocument();
});

it.each([
  [{ email_sent: true, already_in_auth0: false }, "Đã tạo tài khoản và gửi email đặt mật khẩu."],
  [{ email_sent: false, already_in_auth0: false },
    "Đã tạo tài khoản nhưng chưa gửi được email. Hãy chọn “Gửi lại email đặt mật khẩu”."],
  [{ email_sent: false, already_in_auth0: true },
    "Đã thêm tài khoản có sẵn trên Auth0. Mật khẩu cũ vẫn dùng được; nếu bác sĩ chưa có mật khẩu, hãy chọn “Gửi lại email đặt mật khẩu”."],
])("reports the result of creating: %j", async (result, message) => {
  create.mockResolvedValue({ account: AN, ...result });
  submit(await openCreate());
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(create).toHaveBeenCalledExactlyOnceWith({ name: "BS. Chi", email: "chi@x.test" });
  // A notice is a dialog too, so the form is recognised by its field.
  await waitFor(() => expect(screen.queryByLabelText("Họ và tên")).not.toBeInTheDocument());
  expect(list).toHaveBeenCalledTimes(2);
});

it("keeps the dialog and what was typed when creating fails", async () => {
  create.mockRejectedValue(new ApiError("account_exists", "Email này đã có tài khoản.", 409));
  const dialog = await openCreate();
  submit(dialog);
  expect(await within(dialog).findByText("Email này đã có tài khoản.")).toBeInTheDocument();
  expect(within(dialog).getByLabelText("Họ và tên")).toHaveValue("BS. Chi");
  expect(within(dialog).getByLabelText("Email")).toHaveValue("chi@x.test");
  expect(list).toHaveBeenCalledTimes(1);
});

it("creates once on a double click", async () => {
  let finish!: () => void;
  create.mockImplementation(() => new Promise((resolve) => {
    finish = () => resolve({ account: AN, email_sent: true, already_in_auth0: false });
  }));
  const dialog = await openCreate();
  const button = within(dialog).getByRole("button", { name: "Tạo tài khoản" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(button).toBeDisabled());
  expect(create).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});

it("asks for both values before calling the server", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
  const dialog = await screen.findByRole("dialog");
  submit(dialog);
  expect(await within(dialog).findByText("Vui lòng nhập họ và tên.")).toBeInTheDocument();
  expect(within(dialog).getByText("Vui lòng nhập email hợp lệ.")).toBeInTheDocument();
  expect(create).not.toHaveBeenCalled();
});

it("locks only after confirmation", async () => {
  await show();
  await choose("BS. An", "Khóa");
  const dialog = await screen.findByRole("alertdialog");
  expect(within(dialog).getByText("Khóa tài khoản này?")).toBeInTheDocument();
  expect(within(dialog).getByText(
    "BS. An sẽ mất quyền dùng ứng dụng ngay lập tức. Các phiên đã tạo vẫn được giữ lại.")).toBeInTheDocument();
  expect(lockAccount).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Khóa tài khoản" }));
  expect(await screen.findByText("Đã khóa tài khoản BS. An.")).toBeInTheDocument();
  expect(lockAccount).toHaveBeenCalledExactlyOnceWith("a1");
  expect(list).toHaveBeenCalledTimes(2);
});

it("keeps the lock dialog open with the reason when locking fails", async () => {
  vi.mocked(lockAccount).mockRejectedValue(new ApiError("x", "Máy chủ lỗi.", 500));
  await show();
  await choose("BS. An", "Khóa");
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Khóa tài khoản" }));
  expect(await within(dialog).findByText("Máy chủ lỗi.")).toBeInTheDocument();
});

it("cannot lock the admin's own account", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Thao tác với Quản Trị" }));
  expect(await screen.findByRole("menuitem", { name: "Khóa" })).toHaveAttribute("aria-disabled", "true");
});

it("unlocks a locked account", async () => {
  await show();
  await choose("BS. Bình", "Mở khóa");
  expect(await screen.findByText("Đã mở khóa tài khoản BS. Bình.")).toBeInTheDocument();
  expect(unlockAccount).toHaveBeenCalledExactlyOnceWith("b1");
  expect(list).toHaveBeenCalledTimes(2);
});

it("sends the password email again, or says why not", async () => {
  await show();
  await choose("BS. An", "Gửi lại email đặt mật khẩu");
  expect(await screen.findByText("Đã gửi email đặt mật khẩu cho an@x.test.")).toBeInTheDocument();
  expect(resendPasswordEmail).toHaveBeenCalledWith("a1");
  vi.mocked(resendPasswordEmail).mockRejectedValue(new ApiError("x", "Không gửi được.", 502));
  await choose("BS. An", "Gửi lại email đặt mật khẩu");
  expect(await screen.findByText("Không gửi được.")).toBeInTheDocument();
  expect(screen.queryByText("Đã gửi email đặt mật khẩu cho an@x.test.")).not.toBeInTheDocument();
});

it("renames an account", async () => {
  await show();
  await choose("BS. An", "Sửa tên");
  const dialog = await screen.findByRole("dialog");
  const input = within(dialog).getByLabelText("Họ và tên");
  expect(input).toHaveValue("BS. An");
  fireEvent.change(input, { target: { value: " BS. Ánh " } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã đổi tên thành BS. Ánh.")).toBeInTheDocument();
  expect(renameAccount).toHaveBeenCalledExactlyOnceWith("a1", "BS. Ánh");
  expect(list).toHaveBeenCalledTimes(2);
});

const toastOf = async (text: string) =>
  (await screen.findByText(text, { selector: "[data-slot=toast] *" })).closest("[data-slot=toast]")!;

describe("notices", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("closes a success notice by itself after four seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await show();
    await choose("BS. An", "Gửi lại email đặt mật khẩu");
    const notice = await toastOf("Đã gửi email đặt mật khẩu cho an@x.test.");
    expect(notice).toHaveAttribute("data-type", "success");
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(notice).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
  });

  it.each([
    ["warning", "Đã tạo tài khoản nhưng chưa gửi được email. Hãy chọn “Gửi lại email đặt mật khẩu”."],
    ["error", "Không gửi được."],
  ])("keeps a %s notice until it is closed", async (type, message) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    create.mockResolvedValue({ account: AN, email_sent: false, already_in_auth0: false });
    vi.mocked(resendPasswordEmail).mockRejectedValue(new ApiError("x", "Không gửi được.", 502));
    if (type === "warning") submit(await openCreate());
    else { await show(); await choose("BS. An", "Gửi lại email đặt mật khẩu"); }
    const notice = await toastOf(message);
    expect(notice).toHaveAttribute("data-type", type);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(notice).toBeInTheDocument();
    fireEvent.click(within(notice as HTMLElement).getByLabelText("Đóng"));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
  });
});
