import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, getSession: (...a: unknown[]) => getSession(...a) };
});

import { Workspace } from "@/components/session/workspace";
import { ApiError } from "@/lib/api/client";

const detail = {
  id: "s1",
  created_at: "2026-12-19T00:00:00Z",
  utterances: [],
  report: {
    version: 1,
    utterance_basis: [],
    state: {
      section_i: { patient_name: "Nguyễn Văn Thử", patient_code: "BN001" },
      exam_date: "2026-12-19",
      fields: {},
    },
  },
};

beforeEach(() => getSession.mockReset());

it("shows name, code and exam date once loaded", async () => {
  getSession.mockResolvedValue(detail);
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByText("Nguyễn Văn Thử")).toBeInTheDocument();
  expect(screen.getByText(/Mã: BN001/)).toBeInTheDocument();
  expect(screen.getByText(/Ngày thực hiện: 19\/12\/2026/)).toBeInTheDocument();
  expect(screen.getByText("Ghi âm")).toBeInTheDocument();
  expect(screen.getByText("Báo cáo")).toBeInTheDocument();
});

it("shows the error message and retries", async () => {
  getSession.mockRejectedValueOnce(new ApiError("session_not_found", "Không tìm thấy phiên.", 404));
  getSession.mockResolvedValueOnce(detail);
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByText("Không tìm thấy phiên.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Nguyễn Văn Thử")).toBeInTheDocument();
  expect(getSession).toHaveBeenCalledTimes(2);
});
