import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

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
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("shows name, code and exam date once loaded", async () => {
  getSession.mockResolvedValue(detail);
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByRole("heading", { name: "Nguyễn Văn Thử" })).toBeInTheDocument();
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
  expect(await screen.findByRole("heading", { name: "Nguyễn Văn Thử" })).toBeInTheDocument();
  expect(getSession).toHaveBeenCalledTimes(2);
});

it("plays the selected evidence once and uses the matching recording URL", async () => {
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://api.example.test");
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  getSession.mockResolvedValue({
    ...detail,
    utterances: [1, 2].map((seq) => ({
      id: `u${seq}`, seq, asr_status: "done", included: true,
      asr_text: seq === 1 ? "Đo LVIDd 48 mm." : "EF 62%.",
    })),
    report: {
      ...detail.report,
      state: {
        ...detail.report.state,
        fields: { lvidd: {
          value: 48, unit: "mm", status: "recorded", source: "dictation",
          evidence: [{ utterance_id: "u1", quote: "LVIDd 48 mm" }],
        } },
      },
    },
  });
  const { container, unmount } = render(<Workspace sessionId="s1" />);
  fireEvent.click(await screen.findByRole("button", { name: /Nghe lượt #1, .*LVIDd 48 mm/ }));
  expect(play).toHaveBeenCalledTimes(1);
  expect(container.querySelector("audio")).toHaveAttribute(
    "src", "https://api.example.test/api/sessions/s1/utterances/u1/audio",
  );
  expect(screen.getByText("LVIDd 48 mm")).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Nghe lượt #2" }));
  expect(pause).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledTimes(2);
  expect(container.querySelectorAll("audio")).toHaveLength(1);
  expect(container.querySelector("audio")).toHaveAttribute(
    "src", "https://api.example.test/api/sessions/s1/utterances/u2/audio",
  );
  unmount();
  expect(pause).toHaveBeenCalledTimes(2);
});

it("drops old session responses when navigating during load", async () => {
  let release!: (session: typeof detail) => void;
  getSession.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
  getSession.mockResolvedValueOnce({ ...detail, id: "s2", report: {
    ...detail.report, state: { ...detail.report.state, section_i: { patient_name: "Synthetic B", patient_code: "B" } },
  } });
  const { rerender } = render(<Workspace sessionId="s1" />);
  rerender(<Workspace sessionId="s2" />);
  await screen.findByRole("heading", { name: "Synthetic B" });
  release(detail);
  await Promise.resolve();
  expect(screen.queryByText("Mã: BN001")).toBeNull();
});
