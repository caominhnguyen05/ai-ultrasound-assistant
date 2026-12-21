import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ExportsMenu } from "@/components/exports/exports-menu";

const BASE = "http://api.test";
const exports = [
  { id: "e2", version: 5, created_at: "2026-12-21T03:10:00Z", filename: "f_v5.docx" },
  { id: "e1", version: 3, created_at: "2026-12-21T01:00:00Z", filename: "f_v3.docx" },
];

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE));
afterEach(() => vi.unstubAllEnvs());

it("is hidden without exports", () => {
  const { container } = render(<ExportsMenu sessionId="s1" exports={[]} currentVersion={1} />);
  expect(container).toBeEmptyDOMElement();
});

it("links every export and labels older versions", async () => {
  render(<ExportsMenu sessionId="s1" exports={exports} currentVersion={5} />);
  fireEvent.click(screen.getByRole("button", { name: /Các bản đã xuất/ }));
  const items = await screen.findAllByRole("menuitem");
  expect(items.map((i) => i.textContent)).toEqual(["21/12/2026 10:10 · v5", "21/12/2026 08:00 · v3Bản cũ"]);
  expect(items[0]).toHaveAttribute("href", `${BASE}/api/sessions/s1/exports/e2`);
  expect(items[1]).toHaveAttribute("href", `${BASE}/api/sessions/s1/exports/e1`);
});

it("labels every export old after an edit", async () => {
  render(<ExportsMenu sessionId="s1" exports={exports} currentVersion={6} />);
  fireEvent.click(screen.getByRole("button", { name: /Các bản đã xuất/ }));
  expect(await screen.findAllByText("Bản cũ")).toHaveLength(2);
});

it("separates exports with a line between each pair", async () => {
  render(<ExportsMenu sessionId="s1" exports={exports} currentVersion={5} />);
  fireEvent.click(screen.getByRole("button", { name: /Các bản đã xuất/ }));
  await screen.findAllByRole("menuitem");
  expect(screen.getAllByRole("separator")).toHaveLength(exports.length - 1);
});
