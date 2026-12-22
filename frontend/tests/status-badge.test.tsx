import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { STATUS_LABEL, StatusBadge } from "@/components/session/status-badge";

it("maps every API status to the workspace label", () => {
  render(<>{Object.values(STATUS_LABEL).map((status) => <StatusBadge key={status} status={status} />)}</>);
  expect(screen.getByText("Nháp")).toHaveAttribute("data-variant", "outline");
  expect(screen.getByText("Đã xuất")).toHaveAttribute("data-variant", "secondary");
  expect(screen.getByText("Đã sửa sau khi xuất")).toHaveAttribute("data-variant", "outline");
});

it("marks each badge with its status for styling", () => {
  render(<>{Object.values(STATUS_LABEL).map((status) => <StatusBadge key={status} status={status} />)}</>);
  for (const status of Object.values(STATUS_LABEL)) {
    expect(screen.getByText(status)).toHaveAttribute("data-status", status);
  }
});
