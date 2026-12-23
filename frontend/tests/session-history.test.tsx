import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { SessionHistory } from "@/components/history/session-history";
import { ApiError, deleteSession, listSessions } from "@/lib/api/client";
import type { SessionPage } from "@/lib/api/types";

vi.mock("@/lib/api/client", async (original) => ({
  ...await original<typeof import("@/lib/api/client")>(),
  listSessions: vi.fn(),
  deleteSession: vi.fn(),
}));

const list = vi.mocked(listSessions);
const remove = vi.mocked(deleteSession);
const row = {
  id: "synthetic/id", patient_name: "Nguyễn An", patient_code: "SYN-01", utterance_count: 2,
  status: "exported" as const, exam_date: "2026-12-19",
  created_at: "2026-12-19T01:05:00Z", updated_at: "2026-12-20T01:05:00Z",
};
const page = (items = [row], total = items.length, number = 1): SessionPage =>
  ({ items, total, page: number, limit: 20 });
const search = () => screen.getByRole("textbox", { name: "Tìm phiên" });

beforeEach(() => { list.mockReset(); remove.mockReset(); });

it("shows the date, opening links, code, status and update time", async () => {
  list.mockResolvedValue(page());
  render(<SessionHistory />);
  expect(screen.getByRole("status", { name: "Đang tải lịch sử phiên" })).toBeInTheDocument();
  const link = await screen.findByRole("link", { name: row.patient_name });
  expect(link).toHaveAttribute("href", "/sessions/synthetic%2Fid");
  for (const value of ["19/12/2026", "20/12/2026 08:05", "SYN-01", "2", "Đã xuất"]) {
    expect(screen.getByText(value)).toBeInTheDocument();
  }
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});

it("shows only the latest response for paging and search", async () => {
  let resolveSecond!: (result: SessionPage) => void;
  let resolveThird!: (result: SessionPage) => void;
  let resolveAn!: (result: SessionPage) => void;
  list.mockImplementation(({ page: number, q }) => {
    if (q === "an") return new Promise((resolve) => { resolveAn = resolve; });
    if (q === "anh") return Promise.resolve(page([{ ...row, patient_name: "Anh" }]));
    if (number === 2) return new Promise((resolve) => { resolveSecond = resolve; });
    if (number === 3) return new Promise((resolve) => { resolveThird = resolve; });
    return Promise.resolve(page([row], 55));
  });
  render(<SessionHistory />);
  await screen.findByText(row.patient_name);
  fireEvent.click(screen.getByRole("button", { name: "Trang 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Trang 3" }));
  await act(async () => resolveThird(page([{ ...row, patient_name: "Trang ba" }], 55, 3)));
  await act(async () => resolveSecond(page([{ ...row, patient_name: "Trang hai" }], 55, 2)));
  expect(screen.getByText("Trang ba")).toBeInTheDocument();
  expect(screen.queryByText("Trang hai")).not.toBeInTheDocument();
  fireEvent.change(search(), { target: { value: "an" } });
  expect(resolveAn).toBeUndefined();
  await waitFor(() => expect(resolveAn).toBeDefined());
  fireEvent.change(search(), { target: { value: "anh" } });
  await screen.findByText("Anh");
  await act(async () => resolveAn(page([{ ...row, patient_name: "An cũ" }])));
  expect(screen.queryByText("An cũ")).not.toBeInTheDocument();
  expect(list).toHaveBeenLastCalledWith({ q: "anh", page: 1 }, expect.any(AbortSignal));
});

it("distinguishes empty history, no match, and the server error with retry", async () => {
  list.mockRejectedValueOnce(new ApiError("error", "Lỗi máy chủ.", 502)).mockResolvedValue(page([]));
  render(<SessionHistory />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Lỗi máy chủ.");
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await screen.findByText("Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu.");
  fireEvent.change(search(), { target: { value: "xyz" } });
  await screen.findByText("Không tìm thấy phiên phù hợp.");
});

it("keeps a failed delete open and refetches the same search after success", async () => {
  list.mockResolvedValue(page());
  remove.mockRejectedValueOnce(new ApiError("delete_storage_failed", "Không xóa được tệp ghi âm hoặc tệp xuất. Vui lòng thử lại.", 502));
  remove.mockResolvedValueOnce(undefined);
  render(<SessionHistory />);
  await screen.findByText(row.patient_name);
  fireEvent.change(search(), { target: { value: "nguyen" } });
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ q: "nguyen", page: 1 }, expect.any(AbortSignal)));
  fireEvent.click(await screen.findByRole("button", { name: `Xoá phiên ${row.patient_name}` }));
  const dialog = screen.getByRole("alertdialog");
  expect(dialog).toHaveTextContent(row.patient_code);
  fireEvent.click(within(dialog).getByRole("button", { name: "Xoá phiên" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Không xóa được tệp");
  expect(screen.getByText(row.patient_name)).toBeInTheDocument();
  list.mockResolvedValue(page([]));
  fireEvent.click(within(dialog).getByRole("button", { name: "Xoá phiên" }));
  await screen.findByText("Không tìm thấy phiên phù hợp.");
  expect(list).toHaveBeenLastCalledWith({ q: "nguyen", page: 1 }, expect.any(AbortSignal));
});

it("sends one delete and goes back after deleting the only row of the last page", async () => {
  let finish!: () => void;
  let deleted = false;
  remove.mockImplementation(() => new Promise<void>((resolve) => { finish = () => { deleted = true; resolve(); }; }));
  list.mockImplementation(({ page: number }) =>
    Promise.resolve(page(deleted && number === 3 ? [] : [row], deleted ? 40 : 41, number)),
  );
  render(<SessionHistory />);
  await screen.findByText("Hiển thị 1–20 trên 41 phiên");
  fireEvent.click(screen.getByRole("button", { name: "Trang 3" }));
  await screen.findByText("Hiển thị 41–41 trên 41 phiên");
  fireEvent.click(await screen.findByRole("button", { name: `Xoá phiên ${row.patient_name}` }));
  const dialog = screen.getByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: `Xoá phiên ${row.patient_name}` }));
  const confirm = within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá phiên" });
  act(() => { confirm.click(); confirm.click(); });
  expect(remove).toHaveBeenCalledExactlyOnceWith(row.id);
  expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Đang xoá…" })).toBeDisabled();
  expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Hủy" })).toBeDisabled();
  await act(async () => finish());
  await screen.findByText("Hiển thị 21–40 trên 40 phiên");
  expect(list).toHaveBeenLastCalledWith({ q: "", page: 2 }, expect.any(AbortSignal));
});

it("disables stale delete targets while search is debouncing and treats 404 as success", async () => {
  list.mockResolvedValue(page());
  remove.mockRejectedValue(new ApiError("session_not_found", "Không tìm thấy phiên.", 404));
  render(<SessionHistory />);
  await screen.findByText(row.patient_name);
  fireEvent.change(search(), { target: { value: "nguyen" } });
  expect(screen.getByRole("button", { name: "Xoá phiên Nguyễn An" })).toBeDisabled();
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ q: "nguyen", page: 1 }, expect.any(AbortSignal)));
  fireEvent.click(await screen.findByRole("button", { name: "Xoá phiên Nguyễn An" }));
  list.mockResolvedValue(page([]));
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá phiên" }));
  await screen.findByText("Không tìm thấy phiên phù hợp.");
  expect(list).toHaveBeenLastCalledWith({ q: "nguyen", page: 1 }, expect.any(AbortSignal));
});

it("lists name with code, without a separate Mở link", async () => {
  list.mockResolvedValue(page());
  render(<SessionHistory />);
  const link = await screen.findByRole("link", { name: row.patient_name });
  expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
    ["Họ và tên", "Ngày thực hiện", "Lượt ghi âm", "Trạng thái", "Cập nhật lúc", "Thao tác"]);
  expect(link.closest("td")).toHaveTextContent(row.patient_code);
  expect(screen.queryByRole("link", { name: "Mở" })).toBeNull();
});

it("keeps the search box and Phiên mới usable while loading, on error and with no results", async () => {
  list.mockRejectedValueOnce(new ApiError("error", "Lỗi máy chủ.", 502)).mockResolvedValue(page([]));
  render(<SessionHistory heading={<h1>Lịch sử phiên</h1>} />);
  const usable = () => {
    expect(search()).toBeEnabled();
    expect(screen.getByRole("link", { name: "Phiên mới" })).toHaveAttribute("href", "/sessions/new");
  };
  expect(screen.getByRole("heading", { name: "Lịch sử phiên" })).toBeInTheDocument();
  usable();
  await screen.findByRole("alert");
  usable();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await screen.findByText("Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu.");
  usable();
});

it("the delete dialog's close button closes it without deleting, and is disabled while deleting", async () => {
  list.mockResolvedValue(page());
  remove.mockReturnValue(new Promise(() => {}));
  render(<SessionHistory />);
  const open = async () => {
    fireEvent.click(await screen.findByRole("button", { name: `Xoá phiên ${row.patient_name}` }));
    return within(screen.getByRole("alertdialog"));
  };
  fireEvent.click((await open()).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(remove).not.toHaveBeenCalled();
  const dialog = await open();
  fireEvent.click(dialog.getByRole("button", { name: "Xoá phiên" }));
  expect(dialog.getByRole("button", { name: "Đóng" })).toBeDisabled();
});

it("keeps the table and says inside it that there is nothing to list", async () => {
  list.mockResolvedValue(page([]));
  render(<SessionHistory />);
  const message = await screen.findByText("Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu.");
  const table = screen.getByRole("table", { name: "Lịch sử phiên" });
  expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
  expect(message.closest("td")).toHaveAttribute("colspan", "6");
  expect(within(table).getByRole("status")).toBe(message);
  fireEvent.change(search(), { target: { value: "xyz" } });
  const noMatch = await screen.findByText("Không tìm thấy phiên phù hợp.");
  expect(noMatch.closest("table")).toBe(screen.getByRole("table", { name: "Lịch sử phiên" }));
});
