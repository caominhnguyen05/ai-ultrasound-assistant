import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { PrimaryButton, primaryButtonClass } from "@/components/common/primary-button";

it("uses the shared blue style and lets callers override the shape", () => {
  render(<PrimaryButton className="rounded-full">Lưu</PrimaryButton>);
  const classes = screen.getByRole("button", { name: "Lưu" }).className.split(" ");
  expect(classes).toEqual(expect.arrayContaining(["bg-action", "h-10", "rounded-full"]));
  expect(classes).not.toContain("bg-primary");
  expect(classes).not.toContain("rounded-[6px]");
});

it("does not fire while disabled", () => {
  const onClick = vi.fn();
  render(<PrimaryButton disabled onClick={onClick}>Lưu</PrimaryButton>);
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(onClick).not.toHaveBeenCalled();
});

it("gives links the same style", () => {
  expect(primaryButtonClass().split(" ")).toEqual(expect.arrayContaining(["bg-action", "h-10"]));
});
