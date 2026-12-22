import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const getSession = vi.fn();
const finalizeReport = vi.fn();
const patchReport = vi.fn();
const startDownload = vi.fn();
const setInclusion = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return {
    ...actual,
    getSession: (...a: unknown[]) => getSession(...a),
    finalizeReport: (...a: unknown[]) => finalizeReport(...a),
    patchReport: (...a: unknown[]) => patchReport(...a),
    setInclusion: (...a: unknown[]) => setInclusion(...a),
  };
});
vi.mock("@/lib/download", () => ({ startDownload: (url: string) => startDownload(url) }));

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

beforeEach(() => {
  getSession.mockReset();
  finalizeReport.mockReset();
  patchReport.mockReset();
  startDownload.mockReset();
});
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
  getSession.mockRejectedValueOnce(new ApiError("network_error", "Không kết nối được máy chủ.", 0));
  getSession.mockResolvedValueOnce(detail);
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByText("Không kết nối được máy chủ.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByRole("heading", { name: "Nguyễn Văn Thử" })).toBeInTheDocument();
  expect(getSession).toHaveBeenCalledTimes(2);
});

it("plays the selected evidence once and uses the matching recording URL", async () => {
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
    "src", "/api/sessions/s1/utterances/u1/audio",
  );
  expect(screen.getByText("LVIDd 48 mm")).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "Nghe lại lượt #2" }));
  expect(pause).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledTimes(2);
  expect(container.querySelectorAll("audio")).toHaveLength(1);
  expect(container.querySelector("audio")).toHaveAttribute(
    "src", "/api/sessions/s1/utterances/u2/audio",
  );
  unmount();
  expect(pause).toHaveBeenCalledTimes(2);
});

it("shows a failed exclude in a red that stays readable on the panel", async () => {
  getSession.mockResolvedValue({ ...detail, utterances: [{ id: "u1", seq: 1, asr_status: "done", included: true, asr_text: "EF 62%." }] });
  setInclusion.mockRejectedValue(new ApiError("version_conflict", "Phiên đã thay đổi.", 409));
  render(<Workspace sessionId="s1" />);
  fireEvent.click(await screen.findByRole("button", { name: "Loại khỏi báo cáo" }));
  expect(await screen.findByText("Phiên đã thay đổi.")).toHaveClass("text-red-800");
});

it("scrolls only the recordings list in the left panel", async () => {
  getSession.mockResolvedValue({ ...detail, utterances: [{ id: "u1", seq: 1, asr_status: "done", included: true, asr_text: "EF 62%." }] });
  render(<Workspace sessionId="s1" />);
  const list = await screen.findByTestId("utterance-scroll");
  const card = list.closest("[data-slot=card]")!;
  expect(card.className).not.toContain("overflow-y-auto");
  expect([...card.querySelectorAll("*")].filter((el) => /overflow-y-auto/.test(el.getAttribute("class") ?? ""))).toEqual([list]);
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

it("shows the draft status and no exports menu for a new session", async () => {
  getSession.mockResolvedValue(detail);
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByText("Nháp")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Các bản đã xuất/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Hoàn tất & tải DOCX" })).toBeInTheDocument();
});

it("status and old label follow the version", async () => {
  const lvef = { value: 60, unit: "%", status: "recorded", source: "manual", evidence: [], warnings: [] };
  const fields = { lvef, lvidd: { status: "not_assessed" } };
  const base = { ...detail, report: { ...detail.report, version: 3, exported_version: null,
    state: { ...detail.report.state, fields } } };
  getSession.mockResolvedValue(base);
  const exported = { id: "e1", version: 3, created_at: "2026-12-19T01:00:00Z", filename: "f_v3.docx" };
  finalizeReport.mockResolvedValue({ export: exported, report: { ...base.report, exported_version: 3 } });
  render(<Workspace sessionId="s1" />);
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất & tải DOCX" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /xác nhận các mục để trống/ }));
  fireEvent.click(screen.getAllByRole("button", { name: "Hoàn tất & tải DOCX" }).at(-1)!);
  await waitFor(() => expect(startDownload).toHaveBeenCalledWith(
    "/api/sessions/s1/exports/e1"));
  expect(await screen.findByText("Đã xuất")).toBeInTheDocument();

  patchReport.mockResolvedValue({ ...base.report, version: 4, exported_version: 3,
    state: { ...base.report.state, fields: { ...fields, lvef: { ...lvef, value: 58 } } } });
  const input = screen.getByRole("textbox", { name: "Phân suất tống máu thất trái" });
  fireEvent.change(input, { target: { value: "58" } });
  fireEvent.blur(input);
  await waitFor(() => expect(patchReport).toHaveBeenCalled());
  expect(await screen.findByText("Đã sửa sau khi xuất")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Các bản đã xuất/ }));
  expect(await screen.findByRole("menuitem", { name: /v3/ })).toHaveTextContent("Bản cũ");
});

it("offers the history, not a retry, when the session does not exist", async () => {
  getSession.mockRejectedValue(new ApiError("session_not_found", "Không tìm thấy phiên.", 404));
  render(<Workspace sessionId="s1" />);
  expect(await screen.findByText("Không tìm thấy phiên.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về lịch sử phiên" })).toHaveAttribute("href", "/sessions");
});

it("treats an address that is not a session id like a missing session", async () => {
  getSession.mockRejectedValue(new ApiError("validation_error", "Dữ liệu gửi lên không hợp lệ.", 422));
  render(<Workspace sessionId="abc" />);
  expect(await screen.findByText("Không tìm thấy phiên.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về lịch sử phiên" })).toHaveAttribute("href", "/sessions");
});
