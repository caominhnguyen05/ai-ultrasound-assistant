import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { FinalizeDialog } from "@/components/finalize/finalize-dialog";
import { ApiError } from "@/lib/api/client";
import type { ExportOut, FieldValue, ReportOut } from "@/lib/api/types";
import { FIELDS } from "@/lib/session/labels";
import type { Blockers } from "@/lib/session/use-dictation-flow";

const NONE: Blockers = { conflicts: [], stale: false, processing: false, failed: false, saving: false, unsaved: [] };
const EXPORT = { id: "e1", version: 3, created_at: "2026-12-21T01:00:00Z", filename: "f_v3.docx" };

function report(fields: Record<string, FieldValue> = {}): ReportOut {
  return {
    version: 3, exported_version: null, utterance_basis: [],
    state: { section_i: { patient_name: "A", patient_code: "B" }, exam_date: "2026-12-21", fields },
  } as ReportOut;
}

/** Every field recorded or not assessed: nothing is blank. */
function complete(extra: Record<string, FieldValue> = {}) {
  return report({
    ...Object.fromEntries(FIELDS.map((f) => [f.key, { status: "not_assessed" } as FieldValue])),
    ...extra,
  });
}

function setup(props: Partial<Parameters<typeof FinalizeDialog>[0]> = {}) {
  const onFinalize = vi.fn<(ack: boolean) => Promise<ExportOut>>().mockResolvedValue(EXPORT);
  const onDone = vi.fn();
  const view = render(
    <>
      <div id="field-lvef" tabIndex={-1}>EF</div>
      <FinalizeDialog report={complete()} blockers={NONE} onFinalize={onFinalize} onDone={onDone} {...props} />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tất & tải DOCX" }));
  return { onFinalize, onDone, view };
}

const confirm = () => screen.getAllByRole("button", { name: "Hoàn tất & tải DOCX" }).at(-1)!;

it("opens the dialog from the header button", () => {
  setup();
  expect(screen.getByRole("dialog", { name: "Hoàn tất báo cáo" })).toBeInTheDocument();
  expect(confirm()).toBeEnabled();
});

it("lists each blocker and disables confirm", () => {
  setup({
    blockers: {
      conflicts: [{ key: "lvef", label: "Phân suất tống máu thất trái" }],
      stale: true, processing: true, failed: true, saving: true, unsaved: [],
    },
  });
  expect(screen.getByText("Chưa thể hoàn tất")).toBeInTheDocument();
  for (const text of [
    "Còn 1 giá trị chờ xử lý xung đột",
    "Báo cáo chưa cập nhật lượt nói mới nhất",
    "Còn lượt ghi âm đang tải lên hoặc đang nhận dạng",
    "Còn lượt ghi âm bị lỗi: thử lại hoặc loại khỏi báo cáo",
    "Đang lưu thay đổi",
  ]) expect(screen.getByText(text)).toBeInTheDocument();
  expect(confirm()).toBeDisabled();
});

it("unsaved edits block with a link to the field", async () => {
  setup({ blockers: { ...NONE, unsaved: [{ key: "lvef", label: "Phân suất tống máu thất trái" }] } });
  expect(screen.getByText("Còn 1 thay đổi chưa lưu")).toBeInTheDocument();
  expect(screen.queryByText("Đang lưu thay đổi")).not.toBeInTheDocument();
  expect(confirm()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Phân suất tống máu thất trái" }));
  await waitFor(() => expect(document.activeElement?.id).toBe("field-lvef"));
});

it("a conflict link closes the dialog and focuses the field", async () => {
  setup({ blockers: { ...NONE, conflicts: [{ key: "lvef", label: "Phân suất tống máu thất trái" }] } });
  fireEvent.click(screen.getByRole("button", { name: "Phân suất tống máu thất trái" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await waitFor(() => expect(document.activeElement?.id).toBe("field-lvef"));
});

it("marks the field it jumped to until focus leaves, and never on a plain focus", async () => {
  setup({ blockers: { ...NONE, conflicts: [{ key: "lvef", label: "Phân suất tống máu thất trái" }] } });
  const row = document.getElementById("field-lvef")!;
  fireEvent.click(screen.getByRole("button", { name: "Phân suất tống máu thất trái" }));
  await waitFor(() => expect(row).toHaveFocus());
  expect(row).toHaveAttribute("data-jumped");
  // In the app the dialog can hand focus to an input inside the row, so leaving that must count too.
  const input = row.appendChild(document.createElement("input"));
  input.focus();
  expect(row).toHaveAttribute("data-jumped");
  input.blur();
  expect(row).not.toHaveAttribute("data-jumped");
  row.focus();
  expect(row).not.toHaveAttribute("data-jumped");
});

it("groups blank fields by report section, with a count and a hint that they are links", () => {
  setup({ report: complete({ lvef: { status: "unrecorded" }, la: { status: "unrecorded" }, conclusions: { status: "unrecorded" } }) });
  const measures = screen.getByRole("group", { name: "III. Các thông số siêu âm tim 2" });
  expect(within(measures).getAllByRole("button")).toHaveLength(2);
  expect(screen.getByRole("group", { name: "V. Kết luận 1" })).toBeInTheDocument();
  expect(screen.getByText("Chọn một mục để đến vị trí đó trong báo cáo.")).toBeInTheDocument();
});

it("lists warnings without blocking", () => {
  setup({ report: complete({ lvef: { status: "recorded", value: 150, warnings: ["range"] } }) });
  expect(screen.getByText("Cảnh báo (không chặn hoàn tất)")).toBeInTheDocument();
  expect(screen.getByText("Phân suất tống máu thất trái: Ngoài khoảng thường gặp")).toBeInTheDocument();
  expect(confirm()).toBeEnabled();
});

it("blank acknowledgement gates confirm", async () => {
  const { onFinalize } = setup({ report: complete({ lvef: { status: "unrecorded" } }) });
  expect(screen.getByText("Các mục để trống (1)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Phân suất tống máu thất trái" })).toBeInTheDocument();
  expect(confirm()).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Tôi đã xem lại báo cáo và xác nhận các mục để trống" }));
  expect(confirm()).toBeEnabled();
  fireEvent.click(confirm());
  await waitFor(() => expect(onFinalize).toHaveBeenCalledWith(true));
});

it("without blanks there is no checkbox", () => {
  setup();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

it("confirm sends one request", async () => {
  let resolve!: (e: ExportOut) => void;
  const onFinalize = vi.fn(() => new Promise<ExportOut>((r) => (resolve = r)));
  setup({ onFinalize });
  const button = confirm();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(onFinalize).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Đang tạo tệp…" })).toBeDisabled();
  await act(async () => resolve(EXPORT));
});

it("confirm disables when a save starts", () => {
  const onFinalize = vi.fn().mockResolvedValue(EXPORT);
  const onDone = vi.fn();
  const { view } = setup({ onFinalize, onDone });
  expect(confirm()).toBeEnabled();
  view.rerender(
    <>
      <div id="field-lvef" tabIndex={-1}>EF</div>
      <FinalizeDialog report={complete()} blockers={{ ...NONE, saving: true }}
        onFinalize={onFinalize} onDone={onDone} />
    </>,
  );
  expect(confirm()).toBeDisabled();
});

it("success hands over the export and closes", async () => {
  const { onDone } = setup();
  fireEvent.click(confirm());
  await waitFor(() => expect(onDone).toHaveBeenCalledWith(EXPORT));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("stale finalize refreshes and keeps the dialog", async () => {
  const onFinalize = vi.fn().mockRejectedValue(
    new ApiError("stale_version", "Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.", 409));
  const { onDone } = setup({ onFinalize });
  fireEvent.click(confirm());
  expect(await screen.findByText("Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu."))
    .toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(onDone).not.toHaveBeenCalled();
});

it("a 409 clears the blank acknowledgement", async () => {
  const onFinalize = vi.fn().mockRejectedValue(
    new ApiError("stale_version", "Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.", 409));
  setup({ onFinalize, report: complete({ lvef: { status: "unrecorded" } }) });
  const ack = screen.getByRole("checkbox", { name: "Tôi đã xem lại báo cáo và xác nhận các mục để trống" });
  fireEvent.click(ack);
  fireEvent.click(confirm());
  await screen.findByText("Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.");
  expect(ack).not.toBeChecked();
  expect(confirm()).toBeDisabled();
});

it("other errors show the server message", async () => {
  const onFinalize = vi.fn().mockRejectedValue(new ApiError("export_storage_failed", "Không lưu được tệp DOCX.", 502));
  setup({ onFinalize });
  fireEvent.click(confirm());
  expect(await screen.findByText("Không lưu được tệp DOCX.")).toBeInTheDocument();
  expect(confirm()).toBeEnabled();
});

it("the round close button closes the dialog", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tất & tải DOCX" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
