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
  render(<ReportPanel report={empty} rejected={[]} stale={false} seqById={seqs} onRetry={noop} />);
  expect(screen.getAllByText("Chưa ghi nhận")).toHaveLength(3);
  expect(screen.getByText("Đường kính thất trái cuối tâm trương")).toBeInTheDocument();
  expect(screen.getByText("Phân suất tống máu thất trái")).toBeInTheDocument();
});

it("shows a recorded value with unit, chip and evidence", () => {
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
  render(<ReportPanel report={r} rejected={[]} stale={false} seqById={seqs} onRetry={noop} />);
  expect(screen.getByText("48 mm")).toBeInTheDocument();
  expect(screen.getByText("Đã ghi nhận")).toBeInTheDocument();
  expect(screen.getByText(/“LVIDd 48 mm”/)).toBeInTheDocument();
  expect(screen.getByText(/Lượt nói #1/)).toBeInTheDocument();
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
    />,
  );
  expect(screen.getByText("Giá trị bị loại")).toBeInTheDocument();
  expect(screen.getByText(/Giá trị không gắn đúng chỉ số/)).toBeInTheDocument();
});

it("shows the stale banner and retries", () => {
  const onRetry = vi.fn();
  render(<ReportPanel report={empty} rejected={[]} stale seqById={seqs} onRetry={onRetry} />);
  expect(screen.getByText("Báo cáo chưa cập nhật lượt nói mới nhất")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
