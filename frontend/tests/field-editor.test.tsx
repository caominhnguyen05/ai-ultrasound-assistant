import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { FieldEditor } from "@/components/report-form/field-editor";
import { ApiError, getSession, patchReport } from "@/lib/api/client";
import type { FieldValue, SessionDetail } from "@/lib/api/types";
import { fieldMeta } from "@/lib/session/labels";
import { useDictationFlow } from "@/lib/session/use-dictation-flow";

vi.mock("@/lib/api/client", async (actual) => ({
  ...await actual<typeof import("@/lib/api/client")>(), patchReport: vi.fn(), getSession: vi.fn(),
}));

const ef = fieldMeta("lvef")!;
const initial: SessionDetail = {
  id: "one", created_at: "", utterances: [], rejected: [],
  report: {
    version: 1, utterance_basis: [],
    state: {
      section_i: { patient_code: "S3", patient_name: "Synthetic" }, exam_date: "2026-12-20",
      fields: { lvef: { value: 62, status: "recorded", source: "dictation", unit: "%" } },
    },
  },
};

function Editor({ field }: { field?: FieldValue }) {
  const { edits, report } = useDictationFlow(initial);
  return <>
    <span>{edits.status}</span>
    <FieldEditor edits={edits} meta={ef} field={field ?? report.state.fields.lvef} />
  </>;
}

const input = () => screen.getByLabelText(ef.label_vi);
const patch = vi.mocked(patchReport);
function enter(value: string) {
  input().focus();
  fireEvent.change(input(), { target: { value } });
  fireEvent.keyDown(input(), { key: "Enter" });
}

beforeEach(() => {
  vi.resetAllMocks();
  patch.mockImplementation(async (_, body) => ({
    ...initial.report, version: body.expected_version + 1,
  }));
});

it("saves a decimal comma once on Enter and ignores unchanged blur and IME", async () => {
  render(<Editor />);
  fireEvent.blur(input());
  expect(patch).not.toHaveBeenCalled();
  input().focus();
  fireEvent.change(input(), { target: { value: "60,5" } });
  fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
  expect(patch).not.toHaveBeenCalled();
  fireEvent.keyDown(input(), { key: "Enter" });
  await screen.findByText("Đã lưu");
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch.mock.calls[0][1].changes).toEqual([
    { op: "set", field: "lvef", value: 60.5, unit: "%", detail: null },
  ]);
});

it("clears explicitly and rejects malformed numbers", async () => {
  render(<Editor />);
  enter("60abc");
  expect(screen.getByRole("alert")).toHaveTextContent("Nhập một số hợp lệ.");
  expect(patch).not.toHaveBeenCalled();
  enter("");
  await screen.findByText("Đã lưu");
  expect(patch.mock.calls[0][1].changes).toEqual([{ op: "clear", field: "lvef" }]);
});

it("requires confirmation when the unit was missing", async () => {
  render(<Editor field={{ status: "uncertain", warnings: ["unit_missing"], value: 62 }} />);
  enter("61");
  expect(patch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Xác nhận %"));
  await screen.findByText("Đã lưu");
  expect(patch.mock.calls[0][1].changes[0]).toMatchObject({ value: 61, unit: "%" });
});

it("serializes edits and cannot erase a newer draft with a delayed response", async () => {
  let release!: () => void;
  patch.mockImplementationOnce(() => new Promise((resolve) => {
    release = () => resolve({ ...initial.report, version: 2 });
  }));
  render(<Editor />);
  enter("60");
  await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
  enter("59");
  fireEvent.change(input(), { target: { value: "58" } });
  await act(async () => release());
  await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
  expect(patch.mock.calls.map(([, body]) => body.expected_version)).toEqual([1, 2]);
  expect(input()).toHaveValue("58");
  expect(screen.getByText("Chưa lưu")).toBeVisible();
});

it("refreshes on stale writes and keeps the draft until an explicit retry", async () => {
  patch.mockRejectedValueOnce(new ApiError("stale_version", "", 409));
  vi.mocked(getSession).mockResolvedValue({ ...initial, report: { ...initial.report, version: 3 } });
  render(<Editor />);
  enter("60");
  await screen.findByText(/Báo cáo đã cập nhật/);
  expect(input()).toHaveValue("60");
  expect(patch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Thử lại"));
  await screen.findByText("Đã lưu");
  expect(patch.mock.calls[1][1].expected_version).toBe(3);
});

it("refreshes after a lost acknowledgement and never retries automatically", async () => {
  patch.mockRejectedValueOnce(new ApiError("network_error", "Mất kết nối", 0));
  vi.mocked(getSession).mockResolvedValue({
    ...initial, report: { ...initial.report, version: 2 },
  });
  render(<Editor />);
  enter("60");
  await screen.findByText("Mất kết nối");
  expect(getSession).toHaveBeenCalledWith("one");
  expect(input()).toHaveValue("60");
  expect(patch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Thử lại"));
  await screen.findByText("Đã lưu");
  expect(patch.mock.calls[1][1].expected_version).toBe(2);
});

it("saves a checkbox immediately with the existing detail", async () => {
  function Valve() {
    const { edits } = useDictationFlow(initial);
    return <FieldEditor edits={edits} meta={fieldMeta("mitral_valve")!}
      field={{ status: "recorded", value: ["regurgitation"], detail: "Synthetic" }} />;
  }
  render(<Valve />);
  fireEvent.click(screen.getByRole("checkbox", { name: "Hẹp" }));
  await waitFor(() => expect(patch).toHaveBeenCalledOnce());
  expect(patch.mock.calls[0][1].changes[0]).toMatchObject({
    field: "mitral_valve", value: ["regurgitation", "stenosis"], detail: "Synthetic",
  });
});
