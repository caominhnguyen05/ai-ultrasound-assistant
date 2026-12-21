import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RecorderPanel } from "@/components/recorder/recorder-panel";
import { RecordingTimeline } from "@/components/recorder/recording-timeline";
import { useRecorder } from "@/lib/recorder/use-recorder";

class FakeRecorder {
  static isTypeSupported = () => true;
  state = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  mimeType: string;
  constructor(
    public stream: unknown,
    opts: { mimeType: string },
  ) {
    this.mimeType = opts.mimeType;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["abc"], { type: this.mimeType }) });
    this.onstop?.();
  }
}

const trackStop = vi.fn();
const stream = { getTracks: () => [{ stop: trackStop }] };

beforeEach(() => {
  trackStop.mockReset();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const getUserMedia = () => navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;

it("shares one microphone stream with LiveWaveform and releases it on stop", async () => {
  const createSource = vi.fn(() => ({ connect: vi.fn() }));
  const close = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("AudioContext", class {
    createAnalyser = () => ({});
    createMediaStreamSource = createSource;
    close = close;
  });
  const onRecorded = vi.fn();
  render(<RecorderPanel onRecorded={onRecorded} stage="idle" />);
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu ghi âm" }));
  const waveform = await screen.findByRole("img", { name: "Sóng âm từ micro" });
  expect(waveform.querySelector("canvas")).toBeInTheDocument();
  expect(getUserMedia()).toHaveBeenCalledOnce();
  await waitFor(() => expect(createSource).toHaveBeenCalledWith(stream));
  expect(trackStop).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Dừng ghi âm" }));
  expect(waveform).not.toBeInTheDocument();
  expect(trackStop).toHaveBeenCalledOnce();
  expect(onRecorded).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it("moves the playhead for eight seconds, then scrolls the ruler underneath it", () => {
  const timeline = (ms: number) => (
    <RecordingTimeline elapsedMs={ms}><canvas /></RecordingTimeline>
  );
  const { container, rerender } = render(timeline(4000));
  const playhead = container.querySelector("canvas")?.nextElementSibling;
  expect(playhead).toHaveStyle({ left: "50%" });
  expect(screen.getByText("00:00")).toHaveStyle({ left: "0%" });
  expect(screen.getByText("00:08")).toHaveStyle({ left: "100%" });
  rerender(timeline(10000));
  expect(playhead).toHaveStyle({ left: "100%" });
  expect(screen.queryByText("00:00")).toBeNull();
  expect(screen.getByText("00:02")).toHaveStyle({ left: "0%" });
  expect(screen.getByText("00:10")).toHaveStyle({ left: "100%" });
});

it("keeps Space, the timer, timeline and auto-stop working without Web Audio", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", undefined);
  const onRecorded = vi.fn();
  render(<RecorderPanel onRecorded={onRecorded} stage="idle" />);
  expect(screen.queryByText("Sẵn sàng")).toBeNull();
  expect(screen.getByRole("button", { name: "Bắt đầu ghi âm" })).toBeEnabled();
  await act(async () => { fireEvent.keyDown(window, { code: "Space" }); });
  expect(screen.getByRole("button", { name: "Dừng ghi âm" })).toBeEnabled();
  expect(screen.queryByText("Đang ghi âm")).toBeNull();
  act(() => vi.advanceTimersByTime(10000));
  expect(screen.getByRole("timer")).toHaveTextContent("00:10");
  expect(screen.queryByText("00:00")).toBeNull();
  expect(screen.getByText("00:02")).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(50000));
  expect(onRecorded).toHaveBeenCalledOnce();
  expect(screen.queryByRole("timer")).toBeNull();
  expect(screen.queryByText("00:02")).toBeNull();
});

it("maps NotAllowedError to mic_denied", async () => {
  getUserMedia().mockRejectedValue({ name: "NotAllowedError" });
  const { result } = renderHook(() => useRecorder(vi.fn()));
  await act(() => result.current.start());
  expect(result.current.state).toMatchObject({ status: "error", error: "mic_denied" });
});

it("maps NotFoundError to mic_missing", async () => {
  getUserMedia().mockRejectedValue({ name: "NotFoundError" });
  const { result } = renderHook(() => useRecorder(vi.fn()));
  await act(() => result.current.start());
  expect(result.current.state.error).toBe("mic_missing");
});

it("reports unsupported when MediaRecorder is missing", async () => {
  vi.stubGlobal("MediaRecorder", undefined);
  const { result } = renderHook(() => useRecorder(vi.fn()));
  await act(() => result.current.start());
  expect(result.current.state).toMatchObject({ status: "error", error: "unsupported" });
});

it("records and delivers a blob on stop", async () => {
  const onRecorded = vi.fn();
  const { result } = renderHook(() => useRecorder(onRecorded));
  await act(() => result.current.start());
  await waitFor(() => expect(result.current.state.status).toBe("recording"));
  act(() => result.current.stop());
  await waitFor(() => expect(onRecorded).toHaveBeenCalledTimes(1));
  const arg = onRecorded.mock.calls[0][0];
  expect(arg.blob.size).toBe(3);
  expect(arg.mime).toBe("audio/webm;codecs=opus");
  await waitFor(() => expect(result.current.state.status).toBe("idle"));
  expect(trackStop).toHaveBeenCalled();
});

it("stops all tracks when unmounted while recording", async () => {
  const onRecorded = vi.fn();
  const { result, unmount } = renderHook(() => useRecorder(onRecorded));
  await act(() => result.current.start());
  await waitFor(() => expect(result.current.state.status).toBe("recording"));
  unmount();
  expect(trackStop).toHaveBeenCalledOnce();
  expect(onRecorded).not.toHaveBeenCalled();
});
