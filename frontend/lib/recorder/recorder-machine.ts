export const MAX_RECORDING_MS = 60_000;

export type RecorderErrorKind = "mic_denied" | "mic_missing" | "unsupported" | "recorder_failed";

export type RecorderState = {
  status: "idle" | "requesting" | "recording" | "stopping" | "error";
  elapsedMs: number;
  error?: RecorderErrorKind;
  stopReason?: "user" | "auto_limit";
};

export type RecorderEvent =
  | { type: "START" }
  | { type: "PERMISSION_GRANTED" }
  | { type: "PERMISSION_DENIED"; kind: RecorderErrorKind }
  | { type: "TICK"; elapsedMs: number }
  | { type: "STOP" }
  | { type: "STOPPED" }
  | { type: "RESET" };

export const initialRecorderState: RecorderState = { status: "idle", elapsedMs: 0 };

export const RECORDER_MESSAGES_VI: Record<RecorderErrorKind, string> = {
  mic_denied: "Không truy cập được micro. Hãy cấp quyền micro cho trình duyệt.",
  mic_missing: "Không tìm thấy micro.",
  unsupported: "Trình duyệt không hỗ trợ ghi âm.",
  recorder_failed: "Ghi âm gặp lỗi. Hãy thử lại.",
};

export function recorderReducer(state: RecorderState, event: RecorderEvent): RecorderState {
  switch (event.type) {
    case "START":
      return state.status === "idle" ? { status: "requesting", elapsedMs: 0 } : state;
    case "PERMISSION_GRANTED":
      return state.status === "requesting" ? { status: "recording", elapsedMs: 0 } : state;
    case "PERMISSION_DENIED":
      return state.status === "requesting" || state.status === "recording"
        ? { status: "error", elapsedMs: 0, error: event.kind }
        : state;
    case "TICK":
      if (state.status !== "recording") return state;
      return event.elapsedMs >= MAX_RECORDING_MS
        ? { status: "stopping", elapsedMs: event.elapsedMs, stopReason: "auto_limit" }
        : { ...state, elapsedMs: event.elapsedMs };
    case "STOP":
      return state.status === "recording"
        ? { status: "stopping", elapsedMs: state.elapsedMs, stopReason: "user" }
        : state;
    case "STOPPED":
      return state.status === "stopping" ? initialRecorderState : state;
    case "RESET":
      return state.status === "error" ? initialRecorderState : state;
  }
}
