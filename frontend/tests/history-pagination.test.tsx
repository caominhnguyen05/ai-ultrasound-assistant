import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { HistoryPagination, pageWindow } from "@/components/history/history-pagination";

it("shows the boundaries, current neighbours and gaps", () => {
  expect(pageWindow(1, 1)).toEqual([1]);
  expect(pageWindow(1, 5)).toEqual([1, 2, "gap", 5]);
  expect(pageWindow(5, 12)).toEqual([1, "gap", 4, 5, 6, "gap", 12]);
  expect(pageWindow(12, 12)).toEqual([1, "gap", 11, 12]);
});

it("shows the range and disables navigation at each end", () => {
  const props = { pages: 3, total: 45, limit: 20, onPage: vi.fn() };
  const { rerender } = render(<HistoryPagination {...props} page={2} />);
  expect(screen.getByText("Hiển thị 21–40 trên 45 phiên")).toBeInTheDocument();
  rerender(<HistoryPagination {...props} page={1} />);
  expect(screen.getByRole("button", { name: "Trước" })).toBeDisabled();
  rerender(<HistoryPagination {...props} page={3} />);
  expect(screen.getByRole("button", { name: "Sau" })).toBeDisabled();
  rerender(<HistoryPagination {...props} total={20} page={1} />);
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});
