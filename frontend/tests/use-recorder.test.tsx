import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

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
afterEach(() => vi.unstubAllGlobals());

const getUserMedia = () => navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;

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
