import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";

// With partialPrefetching the session rows share one page shell, so a click shows the loading screen
// at once. Without it the click shows nothing until the server answers. The mock exposes the prop.
vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean }) => (
    <a data-prefetch={String(prefetch)} {...props} />
  ),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/sessions/abc" }));
vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  listSessions: vi.fn().mockResolvedValue({
    items: [{
      id: "s1", created_at: "2026-12-24T02:00:00Z", patient_name: "Synthetic A", patient_code: "BN001",
      exam_date: "2026-12-24", status: "draft", utterance_count: 0, updated_at: "2026-12-24T02:00:00Z",
    }],
    total: 1, page: 1, limit: 20,
  }),
}));

import { SessionHistory } from "@/components/history/session-history";
import { AppHeader } from "@/components/layout/app-header";

afterEach(cleanup);

it("keeps the default prefetch on the session rows and the new-session button", async () => {
  render(<SessionHistory heading={<h1>Lịch sử phiên</h1>} />);
  expect(await screen.findByRole("link", { name: "Synthetic A" })).toHaveAttribute("data-prefetch", "undefined");
  expect(screen.getByRole("link", { name: "Phiên mới" })).toHaveAttribute("data-prefetch", "undefined");
});

it("in the header, prefetches the session pages but not the landing page", () => {
  render(<AppHeader auth="in" />);
  for (const name of ["Lịch sử phiên", "Phiên mới"]) {
    expect(screen.getByRole("link", { name })).toHaveAttribute("data-prefetch", "undefined");
  }
  expect(screen.getByRole("link", { name: "Trợ lý báo cáo siêu âm tim" })).toHaveAttribute("data-prefetch", "false");
});
