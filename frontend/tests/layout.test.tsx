import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { AppHeader } from "@/components/layout/app-header";

it("renders the exact title", () => {
  render(<AppHeader />);
  expect(screen.getByText("Trợ lý báo cáo siêu âm tim")).toBeInTheDocument();
});
