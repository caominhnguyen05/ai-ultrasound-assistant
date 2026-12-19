import { expect, it } from "vitest";

import {
  MAX_RECORDING_MS,
  RECORDER_MESSAGES_VI,
  initialRecorderState,
  recorderReducer,
} from "@/lib/recorder/recorder-machine";

const run = (events: Parameters<typeof recorderReducer>[1][]) =>
  events.reduce(recorderReducer, initialRecorderState);

it("goes idle -> requesting -> recording", () => {
  expect(run([{ type: "START" }]).status).toBe("requesting");
  expect(run([{ type: "START" }, { type: "PERMISSION_GRANTED" }]).status).toBe("recording");
});

it("auto-stops at 60 s", () => {
  const s = run([
    { type: "START" },
    { type: "PERMISSION_GRANTED" },
    { type: "TICK", elapsedMs: MAX_RECORDING_MS },
  ]);
  expect(MAX_RECORDING_MS).toBe(60_000);
  expect(s).toMatchObject({ status: "stopping", stopReason: "auto_limit" });
});

it("ticks update elapsed time while recording", () => {
  const s = run([
    { type: "START" },
    { type: "PERMISSION_GRANTED" },
    { type: "TICK", elapsedMs: 1250 },
  ]);
  expect(s).toMatchObject({ status: "recording", elapsedMs: 1250 });
});

it("user stop moves to stopping, then back to idle", () => {
  const stopping = run([{ type: "START" }, { type: "PERMISSION_GRANTED" }, { type: "STOP" }]);
  expect(stopping).toMatchObject({ status: "stopping", stopReason: "user" });
  expect(recorderReducer(stopping, { type: "STOPPED" })).toMatchObject({
    status: "idle",
    elapsedMs: 0,
  });
});

it("ignores STOP while idle (double Space) and START while recording", () => {
  expect(run([{ type: "STOP" }])).toEqual(initialRecorderState);
  const rec = run([{ type: "START" }, { type: "PERMISSION_GRANTED" }]);
  expect(recorderReducer(rec, { type: "START" })).toBe(rec);
});

it("permission denied -> error, RESET -> idle", () => {
  const err = run([{ type: "START" }, { type: "PERMISSION_DENIED", kind: "mic_denied" }]);
  expect(err).toMatchObject({ status: "error", error: "mic_denied" });
  expect(recorderReducer(err, { type: "RESET" }).status).toBe("idle");
});

it("has the Vietnamese messages", () => {
  expect(RECORDER_MESSAGES_VI).toEqual({
    mic_denied: "Không truy cập được micro. Hãy cấp quyền micro cho trình duyệt.",
    mic_missing: "Không tìm thấy micro.",
    unsupported: "Trình duyệt không hỗ trợ ghi âm.",
    recorder_failed: "Ghi âm gặp lỗi. Hãy thử lại.",
  });
});
