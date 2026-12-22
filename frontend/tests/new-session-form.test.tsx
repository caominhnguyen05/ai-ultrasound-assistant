import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const createSession = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, createSession: (...a: unknown[]) => createSession(...a) };
});

import { NewSessionForm } from "@/components/session/new-session-form";
import { ApiError } from "@/lib/api/client";

beforeEach(() => {
  push.mockReset();
  createSession.mockReset();
});

it("shows the three required messages and does not submit an empty form", async () => {
  render(<NewSessionForm />);
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  expect(screen.getByText("Vui lòng nhập họ và tên.")).toBeInTheDocument();
  expect(screen.getByText("Vui lòng nhập mã người bệnh.")).toBeInTheDocument();
  expect(screen.getByText("Cần xác nhận chỉ sử dụng dữ liệu giả lập.")).toBeInTheDocument();
  expect(createSession).not.toHaveBeenCalled();
});

it("submits a valid form and navigates to the workspace", async () => {
  createSession.mockResolvedValue({ id: "abc" });
  render(<NewSessionForm />);
  fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: "Nguyễn Văn Thử" } });
  fireEvent.change(screen.getByLabelText(/Mã người bệnh/), { target: { value: "BN001" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi xác nhận chỉ sử dụng dữ liệu giả lập/ }));
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/sessions/abc"));
  expect(createSession).toHaveBeenCalledWith(
    expect.objectContaining({
      patient_name: "Nguyễn Văn Thử",
      patient_code: "BN001",
      synthetic_confirmed: true,
    }),
  );
});

it("shows the API error message", async () => {
  createSession.mockRejectedValue(new ApiError("network_error", "Không kết nối được máy chủ.", 0));
  render(<NewSessionForm />);
  fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: "A" } });
  fireEvent.change(screen.getByLabelText(/Mã người bệnh/), { target: { value: "1" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi xác nhận/ }));
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  expect(await screen.findByText("Không kết nối được máy chủ.")).toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
});

it("shows the exam date read-only", () => {
  render(<NewSessionForm />);
  expect(screen.getByText("Ngày thực hiện")).toBeInTheDocument();
});

// Next keeps this page mounted after navigating away (cacheComponents), so it must reset itself.
it("is blank and usable again after a session is created", async () => {
  createSession.mockResolvedValue({ id: "abc" });
  render(<NewSessionForm />);
  const name = screen.getByLabelText(/Họ và tên/);
  const confirm = screen.getByRole("checkbox", { name: /dữ liệu giả lập/ });
  fireEvent.change(name, { target: { value: "Nguyễn Văn Thử" } });
  fireEvent.change(screen.getByLabelText(/Mã người bệnh/), { target: { value: "BN001" } });
  fireEvent.click(confirm);
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  await waitFor(() => expect(push).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Tạo phiên" })).toBeEnabled();
  expect(name).toHaveValue("");
  expect(screen.getByLabelText(/Mã người bệnh/)).toHaveValue("");
  expect(confirm).not.toBeChecked();
});

it("cancels back to the history with the form cleared and nothing created", () => {
  render(<NewSessionForm />);
  const name = screen.getByLabelText(/Họ và tên/);
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  fireEvent.change(name, { target: { value: "Nguyễn Văn Thử" } });
  fireEvent.click(screen.getByRole("button", { name: "Hủy/Quay lại" }));
  expect(push).toHaveBeenCalledWith("/sessions");
  expect(createSession).not.toHaveBeenCalled();
  expect(name).toHaveValue("");
  expect(screen.queryByText("Vui lòng nhập mã người bệnh.")).toBeNull();
});

it("removes each error as soon as its field is corrected, leaving the others", () => {
  render(<NewSessionForm />);
  fireEvent.click(screen.getByRole("button", { name: "Tạo phiên" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /dữ liệu giả lập/ }));
  expect(screen.queryByText("Cần xác nhận chỉ sử dụng dữ liệu giả lập.")).toBeNull();
  expect(screen.getByText("Vui lòng nhập họ và tên.")).toBeInTheDocument();
  const name = screen.getByLabelText(/Họ và tên/);
  fireEvent.change(name, { target: { value: "  " } });
  expect(screen.getByText("Vui lòng nhập họ và tên.")).toBeInTheDocument();
  fireEvent.change(name, { target: { value: "Test" } });
  expect(screen.queryByText("Vui lòng nhập họ và tên.")).toBeNull();
  expect(name).not.toHaveAttribute("aria-invalid");
  expect(screen.getByText("Vui lòng nhập mã người bệnh.")).toBeInTheDocument();
});
