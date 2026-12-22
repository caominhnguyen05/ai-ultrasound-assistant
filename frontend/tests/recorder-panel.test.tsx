import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { RecorderPanel } from "@/components/recorder/recorder-panel";

it("presents recording as the first action, in a tinted area with a title", () => {
  const { container } = render(<RecorderPanel onRecorded={vi.fn()} stage="idle" />);
  expect(screen.getByText("Bắt đầu ghi âm")).toBeVisible();
  expect(screen.getByText("Space").closest("p")).toHaveTextContent("hoặc nhấn Space");
  expect(screen.getByRole("button", { name: "Bắt đầu ghi âm" })).toBeEnabled();
  expect(container.firstElementChild).toHaveClass("bg-action-soft");
});

it("keeps the title and shows the processing step under it", () => {
  render(<RecorderPanel onRecorded={vi.fn()} stage="recognizing" />);
  expect(screen.getByText("Bắt đầu ghi âm")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Đang nhận dạng");
});
