import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";

afterEach(cleanup);

it("says in Vietnamese that the page does not exist and links to the history", () => {
  render(<NotFound />);
  expect(screen.getByRole("heading", { name: "Không tìm thấy trang" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về lịch sử phiên" })).toHaveAttribute("href", "/sessions");
});

it("offers a retry after a crash without showing the error's own text", () => {
  const retry = vi.fn();
  render(<ErrorPage error={new Error("internal detail")} retry={retry} />);
  expect(screen.getByRole("heading", { name: "Đã xảy ra lỗi" })).toBeInTheDocument();
  expect(screen.queryByText(/internal detail/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(retry).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link", { name: "Về lịch sử phiên" })).toHaveAttribute("href", "/sessions");
});
