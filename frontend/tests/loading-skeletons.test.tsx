import { cleanup, render, screen, within } from "@testing-library/react";
import { Suspense, type ReactElement, type SuspenseProps } from "react";
import { afterEach, expect, test, vi } from "vitest";

import SessionPage from "@/app/sessions/[id]/page";
import { SessionHistory } from "@/components/history/session-history";
import { Workspace } from "@/components/session/workspace";
import { WorkspaceSkeleton } from "@/components/session/workspace-skeleton";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// The requests never settle, so every screen stays in its loading state.
const pending = () => vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));

test("the exam screen loads with a patient bar, a recorder column and a report column", () => {
  pending();
  render(<Workspace sessionId="s1" />);
  const status = screen.getByRole("status", { name: "Đang tải phiên" });
  expect(within(status).getByTestId("skeleton-patient-bar")).toBeTruthy();
  const columns = within(status).getByTestId("skeleton-columns");
  expect(columns.className).toContain("lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
  expect(columns.children).toHaveLength(2);
});

test("the route fallback is the same skeleton, so the screen does not change shape twice", () => {
  const page = SessionPage({
    params: Promise.resolve({ id: "s1" }),
    searchParams: Promise.resolve({}),
  }) as ReactElement<{ children: ReactElement<SuspenseProps> }>;
  const boundary = page.props.children;
  expect(boundary.type).toBe(Suspense);
  expect((boundary.props.fallback as ReactElement).type).toBe(WorkspaceSkeleton);
});

test("the history loads as a table with the real column headings", () => {
  pending();
  render(<SessionHistory />);
  const status = screen.getByRole("status", { name: "Đang tải lịch sử phiên" });
  for (const label of ["Họ và tên", "Ngày thực hiện", "Lượt ghi âm", "Trạng thái", "Cập nhật lúc"]) {
    expect(within(status).getByRole("columnheader", { name: label })).toBeTruthy();
  }
});
