import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { ReportPanel } from "@/components/report-form/report-panel";
import type { ReportOut } from "@/lib/api/types";

const field = (over: Record<string, unknown> = {}) => ({
  value: null,
  unit: null,
  original: null,
  status: "unrecorded",
  source: null,
  evidence: [],
  warnings: [],
  conflict: null,
  ...over,
});
const report = (fields: Record<string, unknown>): ReportOut =>
  ({
    version: 2,
    utterance_basis: [],
    state: { section_i: {}, exam_date: "2026-12-19", fields },
  }) as unknown as ReportOut;

const empty = report({ lvidd: field(), lvids: field(), lvef: field() });
const seqs = { u1: 1 };
const noop = vi.fn();

it("shows unrecorded fields as a dash with the chip", () => {
  render(<ReportPanel report={empty} rejected={[]} stale={false} seqById={seqs} onRetry={noop} onPlay={noop} />);
  expect(screen.getAllByText("Chưa ghi nhận")).toHaveLength(3);
  expect(screen.getByText("Đường kính thất trái cuối tâm trương")).toBeInTheDocument();
  expect(screen.getByText("Phân suất tống máu thất trái")).toBeInTheDocument();
});

it("shows a measurement row and opens the matching evidence", () => {
  const onPlay = vi.fn();
  const r = report({
    lvidd: field({
      value: 48,
      unit: "mm",
      status: "recorded",
      source: "dictation",
      evidence: [{ utterance_id: "u1", quote: "LVIDd 48 mm" }],
    }),
    lvids: field(),
    lvef: field(),
  });
  render(<ReportPanel report={r} rejected={[]} stale={false} seqById={seqs} onRetry={noop} onPlay={onPlay} />);
  expect(screen.getByText("48 mm")).toBeInTheDocument();
  expect(screen.getByText("Đã ghi nhận")).toBeInTheDocument();
  expect(screen.getByRole("table", { name: /Các thông số siêu âm tim/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "III. Thông số" })).toHaveAttribute("href", "#report-III");
  expect(screen.getByRole("heading", { name: "VI. Xác nhận" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Nghe lượt #1.*LVIDd 48 mm/ }));
  expect(onPlay).toHaveBeenCalledWith({ utteranceId: "u1", quote: "LVIDd 48 mm" });
});

it("lists rejected values with a Vietnamese reason", () => {
  render(
    <ReportPanel
      report={empty}
      rejected={[
        { field: "lvids", value: 48, quote: "q", utterance_id: "u1", reason: "binding" },
      ]}
      stale={false}
      seqById={seqs}
      onRetry={noop}
      onPlay={noop}
    />,
  );
  expect(screen.getByText("Giá trị bị loại")).toBeInTheDocument();
  expect(screen.getByText(/Giá trị không gắn đúng chỉ số/)).toBeInTheDocument();
});

it("shows the stale banner and retries", () => {
  const onRetry = vi.fn();
  render(<ReportPanel report={empty} rejected={[]} stale seqById={seqs} onRetry={onRetry} onPlay={noop} />);
  expect(screen.getByText("Báo cáo chưa cập nhật lượt nói mới nhất")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it("shows an updating status and marks the fields busy while the report refreshes", () => {
  render(
    <ReportPanel report={empty} rejected={[]} stale={false} busy seqById={seqs} onRetry={noop} onPlay={noop} />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Đang cập nhật báo cáo…");
  expect(screen.getByTestId("report-fields")).toHaveAttribute("aria-busy", "true");
  expect(screen.getAllByText("Chưa ghi nhận")).toHaveLength(3);
});

it("shows no updating status when idle", () => {
  render(<ReportPanel report={empty} rejected={[]} stale={false} seqById={seqs} onRetry={noop} onPlay={noop} />);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByTestId("report-fields")).toHaveAttribute("aria-busy", "false");
});

it("flags a field whose newer value was rejected", () => {
  const r = report({
    lvidd: field(),
    lvids: field({
      value: 32,
      unit: "mm",
      status: "recorded",
      source: "dictation",
      evidence: [{ utterance_id: "u1", quote: "LVIDs 32 mm" }],
      warnings: ["newer_value_rejected"],
    }),
    lvef: field(),
  });
  render(
    <ReportPanel
      report={r}
      rejected={[
        { field: "lvids", value: 30, quote: "LVIDx 30 mm", utterance_id: "u2", reason: "binding" },
      ]}
      stale={false}
      seqById={{ u1: 1, u2: 2 }}
      onRetry={noop}
      onPlay={noop}
    />,
  );
  expect(screen.getByText("Cần kiểm tra")).toBeInTheDocument();
  expect(screen.getByText("Lượt #2 có giá trị khác bị loại")).toBeInTheDocument();
});

it("shows which utterance each rejected value came from", () => {
  render(
    <ReportPanel
      report={empty}
      rejected={[
        { field: "lvids", value: 30, quote: "q", utterance_id: "u2", reason: "binding" },
        { field: "lvef", value: 62, quote: "q", utterance_id: "u1", reason: "binding" },
      ]}
      stale={false}
      seqById={{ u1: 1, u2: 2 }}
      onRetry={noop}
      onPlay={noop}
    />,
  );
  expect(screen.getByText(/Lượt #2 — .*: 30/)).toBeInTheDocument();
  expect(screen.getByText(/Lượt #1 — .*: 62/)).toBeInTheDocument();
});

const rec = (over: Record<string, unknown>) =>
  field({ status: "recorded", source: "dictation", evidence: [{ utterance_id: "u1", quote: "q" }], ...over });
const show = (fields: Record<string, unknown>) =>
  render(<ReportPanel report={report(fields)} rejected={[]} stale={false} seqById={seqs} onRetry={noop} onPlay={noop} />);

it("renders set options with detail", () => {
  show({ mitral_valve: rec({ value: ["regurgitation"], detail: "nhẹ" }) });
  expect(screen.getByText("Hở — nhẹ")).toBeInTheDocument();
  expect(screen.getByText("Van hai lá")).toBeInTheDocument();
});

it("renders enum option label", () => {
  show({ image_quality: rec({ value: "fair" }) });
  expect(screen.getByText("Trung bình")).toBeInTheDocument();
});

it("renders one row for Van ba lá / van ĐMP", () => {
  show({ tricuspid_pulmonary_valve: rec({ value: "abnormal", detail: "hở vừa" }) });
  expect(screen.getByText("Van ba lá / van ĐMP")).toBeInTheDocument();
  expect(screen.getByText("Bất thường — hở vừa")).toBeInTheDocument();
});

it("renders conclusions as numbered lines", () => {
  show({ conclusions: rec({ value: ["Giãn nhẹ thất trái", "Hở van hai lá nhẹ"] }) });
  expect(screen.getByText(/1\. Giãn nhẹ thất trái\s+2\. Hở van hai lá nhẹ/)).toBeInTheDocument();
});

it("shows Không đánh giá for not_assessed", () => {
  show({ pericardium_other: rec({ status: "not_assessed", value: null }) });
  expect(screen.getByText("Không đánh giá")).toBeInTheDocument();
});

it("shows converted original", () => {
  show({ lvidd: rec({ value: 48, unit: "mm", original: "4,8 cm" }) });
  expect(screen.getByText("48 mm")).toBeInTheDocument();
  expect(screen.getByText("(đọc: 4,8 cm)")).toBeInTheDocument();
});

it("shows warning chips", () => {
  show({
    lvef: rec({ value: 3, unit: "%", warnings: ["range"] }),
    lvidd: rec({ value: 48, unit: "mm", status: "uncertain", warnings: ["unit_missing", "earlier_value_differs"] }),
  });
  expect(screen.getByText("Ngoài khoảng thường gặp")).toBeInTheDocument();
  expect(screen.getByText("Không nghe thấy đơn vị")).toBeInTheDocument();
  expect(screen.getByText("Lượt trước có giá trị khác")).toBeInTheDocument();
  expect(screen.getByText("Cần xác nhận")).toBeInTheDocument();
});
