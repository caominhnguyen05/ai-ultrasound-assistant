import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { AppHeader } from "@/components/layout/app-header";
import { SyntheticBanner } from "@/components/layout/synthetic-banner";

it("renders the exact banner text", () => {
  render(<SyntheticBanner />);
  expect(
    screen.getByText("Bản demo – chỉ dùng dữ liệu giả lập. Không nhập thông tin người bệnh thật."),
  ).toBeInTheDocument();
  expect(screen.getByRole("note")).toBeInTheDocument();
});

it("renders the exact title", () => {
  render(<AppHeader />);
  expect(screen.getByText("Trợ lý báo cáo siêu âm tim")).toBeInTheDocument();
});
