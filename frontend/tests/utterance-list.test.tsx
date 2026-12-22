import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { UtteranceList } from "@/components/utterances/utterance-list";
import type { UtteranceRow } from "@/lib/session/use-dictation-flow";
import type { UtteranceOut } from "@/lib/api/types";

const u = (over: Partial<UtteranceOut>): UtteranceOut =>
  ({
    id: "u1",
    seq: 1,
    asr_status: "done",
    asr_text: "LVIDd 48 mm",
    included: true,
    no_speech_flag: false,
    error_code: null,
    duration_ms: 1000,
    created_at: "",
    ...over,
  }) as UtteranceOut;
const row = (seq: number, utterance: UtteranceOut): UtteranceRow => ({ seq, state: "done", utterance });
const props = { sessionId: "s1", playback: null, onPlay: vi.fn() };

it("shows the transcript and status", () => {
  render(<UtteranceList {...props} rows={[row(1, u({}))]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("LVIDd 48 mm")).toBeInTheDocument();
  expect(screen.getByText("Lượt #1")).toBeInTheDocument();
});

it("keeps each transcript independently collapsible when new recordings arrive", () => {
  const first = row(1, u({ duration_ms: 12300 }));
  const { rerender } = render(<UtteranceList {...props} rows={[first]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("0:12")).toBeVisible();
  const button = screen.getByRole("button", { name: "Thu gọn bản chép lời lượt #1" });
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "false");
  const next = row(2, u({ seq: 2, id: "u2", asr_text: "EF 62%" }));
  rerender(<UtteranceList {...props} rows={[first, next]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("LVIDd 48 mm")).not.toBeVisible();
  expect(screen.getByText("EF 62%")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Mở bản chép lời lượt #1" }));
  expect(screen.getByText("LVIDd 48 mm")).toBeVisible();
});

it("keeps a silence warning visible while its transcript is folded or expanded", () => {
  const silent = row(1, u({ no_speech_flag: true, included: false }));
  render(<UtteranceList {...props} rows={[silent]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("LVIDd 48 mm")).not.toBeVisible();
  expect(screen.getByText("Không đưa vào báo cáo")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Mở bản chép lời lượt #1" }));
  expect(screen.getByText("LVIDd 48 mm")).toBeVisible();
  expect(screen.getByText("Có thể không có lời nói")).toBeVisible();
});

it("retries ASR from stored audio and keeps the same utterance", () => {
  const retry = vi.fn();
  const failed = u({ asr_status: "failed", asr_text: null, error_code: "asr_failed" });
  render(<UtteranceList {...props} rows={[row(1, failed)]}
    actions={{ toggle: vi.fn(), retry }} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("Lỗi nhận dạng")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(retry).toHaveBeenCalledWith(failed);
});

it("asks for a new recording only when audio is unavailable", () => {
  const failed = u({ asr_status: "failed", asr_text: null, error_code: "storage_failed" });
  render(<UtteranceList {...props} rows={[row(1, failed)]}
    actions={{ toggle: vi.fn(), retry: vi.fn() }} onRetryUpload={vi.fn()} />);
  expect(screen.getByText(/Vui lòng ghi lại/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
});

it("flags probably-silent utterances", () => {
  render(
    <UtteranceList {...props}
      rows={[row(1, u({ asr_text: "", no_speech_flag: true, included: false }))]}
      onRetryUpload={vi.fn()}
    />,
  );
  expect(screen.getByText("Có thể không có lời nói")).toBeInTheDocument();
});

it("offers a retry for a failed upload", () => {
  const onRetry = vi.fn();
  render(<UtteranceList {...props} rows={[{ seq: 4, state: "upload_failed" }]} onRetryUpload={onRetry} />);
  expect(screen.getByText("Không tải lên được lượt ghi âm này.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(onRetry).toHaveBeenCalledWith(4);
});

it("shows an empty state", () => {
  render(<UtteranceList {...props} rows={[]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("Chưa có lượt ghi âm.")).toBeInTheDocument();
});

it("is a scrollable container so long sessions stay reachable", () => {
  const rows = Array.from({ length: 8 }, (_, i) => row(i + 1, u({ id: `u${i}`, seq: i + 1 })));
  render(<UtteranceList {...props} rows={rows} onRetryUpload={vi.fn()} />);
  const box = screen.getByTestId("utterance-scroll");
  expect(box.className).toContain("overflow-y-auto");
  expect(box.className).toContain("max-h-");
});

it("lists the newest utterance first", () => {
  const rows = [1, 2, 3].map((n) => row(n, u({ id: `u${n}`, seq: n, asr_text: `text ${n}` })));
  render(<UtteranceList {...props} rows={rows} onRetryUpload={vi.fn()} />);
  const labels = screen.getAllByText(/^Lượt #\d$/).map((el) => el.textContent);
  expect(labels).toEqual(["Lượt #3", "Lượt #2", "Lượt #1"]);
});

it("shows no status or newest tag on a normal recording", () => {
  const rows = [1, 2].map((n) => row(n, u({ id: `u${n}`, seq: n })));
  render(<UtteranceList {...props} rows={rows} onRetryUpload={vi.fn()} />);
  expect(screen.queryByText("Đã nhận dạng")).toBeNull();
  expect(screen.queryByText("Mới nhất")).toBeNull();
});

it("shows minutes in long durations", () => {
  render(<UtteranceList {...props} rows={[row(1, u({ duration_ms: 65000 }))]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("1:05")).toBeInTheDocument();
});

it("offers Nghe lại and marks only the playing recording as active", () => {
  const onPlay = vi.fn();
  const rows = [1, 2].map((n) => row(n, u({ id: `u${n}`, seq: n })));
  const { rerender } = render(<UtteranceList {...props} onPlay={onPlay} rows={rows} onRetryUpload={vi.fn()} />);
  const play = screen.getByRole("button", { name: "Nghe lại lượt #2" });
  expect(play).toHaveTextContent("Nghe lại");
  fireEvent.click(play);
  expect(onPlay).toHaveBeenCalledWith({ utteranceId: "u2" });
  rerender(<UtteranceList {...props} rows={rows} playback={{ utteranceId: "u2", request: 1 }}
    onRetryUpload={vi.fn()} />);
  const items = screen.getAllByRole("listitem");
  expect(items[0]).toHaveAttribute("data-active", "true");
  expect(items[1]).not.toHaveAttribute("data-active");
});

it("keeps a failed recording's message and retry visible", () => {
  const failed = u({ asr_status: "failed", asr_text: null, error_code: "asr_failed" });
  render(<UtteranceList {...props} rows={[row(1, failed)]}
    actions={{ toggle: vi.fn(), retry: vi.fn() }} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("Lỗi nhận dạng")).toBeVisible();
  expect(screen.getByRole("button", { name: "Thử lại" })).toBeVisible();
});

it("lets a long highlighted quote wrap", () => {
  const quote = "buồng tim nhĩ trái giãn nhẹ van hai lá hở nhẹ van động mạch chủ bình thường";
  render(<UtteranceList {...props} rows={[row(1, u({ asr_text: quote }))]}
    playback={{ utteranceId: "u1", quote, request: 1 }} onRetryUpload={vi.fn()} />);
  const mark = screen.getByText(quote);
  expect(mark.tagName).toBe("MARK");
  expect(mark.className).not.toContain("whitespace-nowrap");
});

it("scrolls back to the top when a row is added", () => {
  const rows = [row(1, u({}))];
  const { rerender } = render(<UtteranceList {...props} rows={rows} onRetryUpload={vi.fn()} />);
  const box = screen.getByTestId("utterance-scroll");
  Object.defineProperty(box, "scrollHeight", { configurable: true, value: 900 });
  box.scrollTop = 500;
  rerender(
    <UtteranceList {...props} rows={[...rows, row(2, u({ id: "u2", seq: 2 }))]} onRetryUpload={vi.fn()} />,
  );
  expect(box.scrollTop).toBe(0);
});

it("opens a collapsed transcript and keeps the selected quote in view after a new recording", () => {
  const first = row(1, u({ asr_text: "Đo được LVIDd   48 mm trong lần này." }));
  const next = row(2, u({ id: "u2", seq: 2 }));
  const onRetryUpload = vi.fn();
  const { rerender } = render(<UtteranceList {...props} rows={[first]} onRetryUpload={onRetryUpload} />);
  fireEvent.click(screen.getByRole("button", { name: "Thu gọn bản chép lời lượt #1" }));
  const playback = { utteranceId: "u1", quote: "lvidd 48 mm", request: 1 };
  rerender(<UtteranceList {...props} rows={[first]} playback={playback} onRetryUpload={onRetryUpload} />);
  const highlight = screen.getByText(/LVIDd\s+48 mm/);
  expect(highlight.tagName).toBe("MARK");
  expect(highlight).toHaveFocus();
  expect(highlight).toBeVisible();
  const box = screen.getByTestId("utterance-scroll");
  box.scrollTop = 150;
  rerender(<UtteranceList {...props} rows={[first, next]} playback={playback} onRetryUpload={onRetryUpload} />);
  expect(box.scrollTop).toBe(150);
  expect(highlight).toHaveFocus();
});

it("shows the cap message on a failed row with a manual retry", () => {
  const errorMessage = "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai.";
  const retry = vi.fn();
  render(<UtteranceList {...props} rows={[{ seq: 4, state: "upload_failed", errorMessage }]} onRetryUpload={retry} />);
  expect(screen.getByText(errorMessage)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(retry).toHaveBeenCalledExactlyOnceWith(4);
});

it("shows only the title of a collapsed recording, unless it is excluded", () => {
  const actions = { toggle: vi.fn(), retry: vi.fn() };
  const { rerender } = render(<UtteranceList {...props} actions={actions} rows={[row(1, u({}))]} onRetryUpload={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Thu gọn bản chép lời lượt #1" }));
  expect(screen.queryByRole("button", { name: "Nghe lại lượt #1" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Loại khỏi báo cáo" })).toBeNull();
  rerender(<UtteranceList {...props} actions={actions} rows={[row(1, u({ included: false }))]} onRetryUpload={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Đưa lại vào báo cáo" })).toBeVisible();
});

it.each([false, true])("opens the card when a collapsed recording is put back (silent: %s)", (silent) => {
  const actions = { toggle: vi.fn(), retry: vi.fn() };
  const excluded = [row(1, u({ included: false, no_speech_flag: silent }))];
  const { rerender } = render(<UtteranceList {...props} actions={actions} rows={excluded} onRetryUpload={vi.fn()} />);
  const collapse = screen.queryByRole("button", { name: "Thu gọn bản chép lời lượt #1" });
  if (collapse) fireEvent.click(collapse);
  fireEvent.click(screen.getByRole("button", { name: "Đưa lại vào báo cáo" }));
  rerender(<UtteranceList {...props} actions={actions} rows={[row(1, u({ no_speech_flag: silent }))]} onRetryUpload={vi.fn()} />);
  expect(screen.getByText("LVIDd 48 mm")).toBeVisible();
  expect(screen.getByRole("button", { name: "Nghe lại lượt #1" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Loại khỏi báo cáo" })).toBeVisible();
});

// The default destructive red is below 4.5:1 on the grey-blue panel and cards.
it("shows recording errors in a red that stays readable on grey", () => {
  render(<UtteranceList {...props} onRetryUpload={vi.fn()} rows={[
    { seq: 1, state: "upload_failed", errorMessage: "Tải lên thất bại." },
    row(2, u({ id: "u2", asr_status: "failed", asr_text: null })),
  ]} />);
  expect(screen.getByText("Tải lên thất bại.")).toHaveClass("text-red-800");
  expect(screen.getByText("Không nhận dạng được lượt nói này.")).toHaveClass("text-red-800");
});

it("brings the whole recording into view, then its quote, when evidence is selected", () => {
  const scrolled: string[] = [];
  const original = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function () { scrolled.push(this.tagName); };
  try {
    render(<UtteranceList {...props} rows={[row(1, u({}))]}
      playback={{ utteranceId: "u1", quote: "LVIDd 48 mm", request: 1 }} onRetryUpload={vi.fn()} />);
  } finally {
    Element.prototype.scrollIntoView = original;
  }
  expect(scrolled).toEqual(["LI", "MARK"]);
});
