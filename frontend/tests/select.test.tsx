import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

it("positions the dropdown list below the trigger instead of overlapping", async () => {
  render(
    <Select defaultValue="Nam">
      <SelectTrigger aria-label="Giới tính">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="Nam">Nam</SelectItem>
        <SelectItem value="Nữ">Nữ</SelectItem>
      </SelectContent>
    </Select>,
  );

  fireEvent.click(screen.getByRole("combobox", { name: "Giới tính" }));

  const popup = await waitFor(() => {
    const el = document.querySelector<HTMLElement>('[data-slot="select-content"]');
    expect(el).toBeInTheDocument();
    return el!;
  });

  expect(popup).toHaveAttribute("data-align-trigger", "false");
  expect(popup).toHaveAttribute("data-side", "bottom");
});
