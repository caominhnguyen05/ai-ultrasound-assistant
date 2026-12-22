import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

it("marks the section below the pinned header as the reader scrolls", async () => {
  const { container } = render(
    <ReportPanel report={empty} rejected={[]} stale={false} seqById={seqs}
      onRetry={noop} onPlay={noop} saveStatus="Đã lưu" />,
  );
  const nav = screen.getByRole("navigation", { name: "Các mục báo cáo" });
  const header = nav.closest(".sticky")!;
  expect(header).toContainElement(screen.getByText("Đã lưu"));
  vi.spyOn(header, "getBoundingClientRect").mockReturnValue({ height: 120, bottom: 120 } as DOMRect);
  let scroll = 0;
  Array.from(container.querySelectorAll("h3")).forEach((heading, index) => {
    vi.spyOn(heading, "getBoundingClientRect").mockImplementation(
      () => ({ top: 140 + index * 180 - scroll }) as DOMRect,
    );
  });
  const patient = screen.getByRole("link", { name: "I. Người bệnh" });
  const measurements = screen.getByRole("link", { name: "III. Thông số" });
  expect(patient).toHaveAttribute("aria-current", "location");

  scroll = 400;
  fireEvent.scroll(window);
  await waitFor(() => expect(measurements).toHaveAttribute("aria-current", "location"));
  expect(patient).not.toHaveAttribute("aria-current");
  expect(container.firstElementChild).toHaveStyle("--report-scroll-offset: calc(128px + var(--app-header-h))");

  scroll = 0;
  fireEvent.scroll(window);
  await waitFor(() => expect(patient).toHaveAttribute("aria-current", "location"));
});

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
  expect(screen.getByText("Cần xem (1)")).toBeInTheDocument();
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

it("Cần xem lists review items with Nghe lượt", () => {
  const onPlay = vi.fn();
  render(
    <ReportPanel
      report={report({ mitral_valve: field() })}
      rejected={[
        { field: "mitral_valve", value: ["regurgitation"], quote: "hở vừa", utterance_id: "u1", reason: "text_not_in_quote" },
      ]}
      stale={false}
      seqById={seqs}
      onRetry={noop}
      onPlay={onPlay}
    />,
  );
  expect(screen.getByText("Cần xem (1)")).toBeInTheDocument();
  expect(screen.getByText(/Lượt #1 — Van hai lá: Hở — Nội dung không có trong lời nói/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Nghe lượt #1, Van hai lá/ }));
  expect(onPlay).toHaveBeenCalledWith({ utteranceId: "u1", quote: "hở vừa" });
});

it("Lịch sử is collapsed until Xem tất cả", () => {
  render(
    <ReportPanel
      report={report({ lvef: rec({ value: 58, unit: "%", evidence: [{ utterance_id: "u2", quote: "EF 58%" }] }) })}
      rejected={[{ field: "lvef", value: 60, quote: "EF 60", utterance_id: "u1", reason: "unit_mismatch" }]}
      stale={false}
      seqById={{ u1: 1, u2: 2 }}
      onRetry={noop}
      onPlay={noop}
    />,
  );
  expect(screen.queryByText(/Cần xem/)).toBeNull();
  expect(screen.getByText("Lịch sử")).toBeInTheDocument();
  expect(screen.queryByText(/Lượt #1 — /)).toBeNull();
  const toggle = screen.getByRole("button", { name: "Xem tất cả (1)" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(screen.getByText(/Lượt #1 — Phân suất tống máu thất trái: 60 — Sai đơn vị/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ẩn" })).toHaveAttribute("aria-expanded", "true");
});

it("gives every shown field a focusable anchor for the finalize links", () => {
  const { container } = render(
    <ReportPanel report={report({ lvef: field(), lv_contractility: field({ status: "recorded", value: "normal" }) })}
      rejected={[]} stale={false} seqById={seqs} onRetry={noop} onPlay={noop} />,
  );
  for (const key of ["lvef", "lv_contractility"]) {
    const anchor = container.querySelector(`#field-${key}`);
    expect(anchor).not.toBeNull();
    expect(anchor).toHaveAttribute("tabindex", "-1");
  }
});

it("highlights a report row only when it was jumped to", () => {
  const { container } = show({ lvef: rec({ value: 62, unit: "%" }) });
  const row = container.querySelector("#field-lvef")!;
  expect(row.className).not.toMatch(/focus(-visible)?:ring/);
  expect(row.className).toContain("data-jumped:bg-");
});
