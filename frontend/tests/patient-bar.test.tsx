import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { PatientBar } from "@/components/session/patient-bar";

const scrollTo = (y: number) => {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  act(() => { fireEvent.scroll(window); });
};

afterEach(() => {
  scrollTo(0);
  vi.unstubAllGlobals();
});

it("floats as a box once the page is scrolled, and returns to plain text at the top", () => {
  render(<PatientBar>Nguyễn Văn Thử</PatientBar>);
  const bar = screen.getByRole("banner");
  expect(bar).not.toHaveAttribute("data-floating");
  scrollTo(400);
  expect(bar).toHaveAttribute("data-floating", "true");
  // Depth comes from a shadow below the box only, with no grey outline.
  expect(bar).toHaveClass("border-transparent");
  expect(bar).not.toHaveClass("border-border");
  scrollTo(0);
  expect(bar).not.toHaveAttribute("data-floating");
});

it("reports its height so content can stick below it", () => {
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(52);
  const onHeight = vi.fn();
  render(<PatientBar onHeight={onHeight}>x</PatientBar>);
  act(() => resize());
  expect(onHeight).toHaveBeenLastCalledWith(52);
});
