import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RecorderPanel } from "@/components/recorder/recorder-panel";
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
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const getUserMedia = () => navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;

it("uses the microphone signal for a rolling timeline and clears it on stop", async () => {
  vi.useFakeTimers();
  let peak = 0;
  const close = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("AudioContext", class {
    createAnalyser = () => ({
      getByteTimeDomainData: (data: Uint8Array) => data.fill(128 + peak),
    });
    createMediaStreamSource = () => ({ connect: vi.fn() });
    close = close;
  });
  const { result } = renderHook(() => useRecorder(vi.fn()));
  await act(() => result.current.start());
  act(() => vi.advanceTimersByTime(100));
  expect(result.current.samples[0].level).toBe(0);
  peak = 32;
  act(() => vi.advanceTimersByTime(8000));
  expect(result.current.samples).toHaveLength(80);
  expect(result.current.samples[0]).toEqual({ elapsedMs: 200, level: 0.5 });
  act(() => result.current.stop());
  expect(result.current.samples).toEqual([]);
  expect(close).toHaveBeenCalledOnce();
});

it("toggles with Space, scrolls the time scale and auto-stops even without Web Audio", async () => {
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
  expect(trackStop).toHaveBeenCalled();
  expect(onRecorded).not.toHaveBeenCalled();
});
