import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const uploadUtterance = vi.fn();
const runExtraction = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return {
    ...actual,
    uploadUtterance: (...a: unknown[]) => uploadUtterance(...a),
    runExtraction: (...a: unknown[]) => runExtraction(...a),
  };
});

import { ApiError } from "@/lib/api/client";
import type { ExtractResponse, SessionDetail } from "@/lib/api/types";
import { useDictationFlow } from "@/lib/session/use-dictation-flow";

const report = (version: number, lvidd: number | null = null) => ({
  version,
  utterance_basis: [],
  state: {
    section_i: { patient_name: "A", patient_code: "1" },
    exam_date: "2026-12-19",
    fields: {
      lvidd: {
        value: lvidd,
        unit: lvidd === null ? null : "mm",
        status: lvidd === null ? "unrecorded" : "recorded",
        evidence: [],
        warnings: [],
      },
    },
  },
});
const initial = {
  id: "s1",
  created_at: "2026-12-19T00:00:00Z",
  utterances: [],
  report: report(1),
} as unknown as SessionDetail;

const utt = (seq: number, over: Record<string, unknown> = {}) => ({
  id: `u${seq}`,
  seq,
  asr_status: "done",
  asr_text: "LVIDd 48 mm",
  included: true,
  no_speech_flag: false,
  error_code: null,
  ...over,
});
const extract = (version: number, outcome = "applied", lvidd: number | null = 48) =>
  ({ outcome, report: report(version, lvidd), rejected: [] }) as unknown as ExtractResponse;
const rec = { blob: new Blob(["a"]), durationMs: 1000, mime: "audio/webm" };

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  uploadUtterance.mockReset();
  runExtraction.mockReset();
});

it("extracts once after a done+included upload and updates the report", async () => {
  uploadUtterance.mockResolvedValue(utt(1));
  runExtraction.mockResolvedValue(extract(2));
  const { result } = renderHook(() => useDictationFlow(initial));
  act(() => result.current.onRecorded(rec));
  await waitFor(() => expect(result.current.report.version).toBe(2));
  expect(runExtraction).toHaveBeenCalledTimes(1);
  expect(uploadUtterance.mock.calls[0][1]).toBe(1);
  expect(result.current.reportStale).toBe(false);
});

it("never overlaps two extractions", async () => {
  uploadUtterance.mockImplementation(async (_s: string, seq: number) => utt(seq));
  const first = deferred<ExtractResponse>();
  runExtraction.mockReturnValueOnce(first.promise).mockResolvedValueOnce(extract(3));
  const { result } = renderHook(() => useDictationFlow(initial));
  act(() => {
    result.current.onRecorded(rec);
    result.current.onRecorded(rec);
  });
  await waitFor(() => expect(runExtraction).toHaveBeenCalledTimes(1));
  await act(() => Promise.resolve());
  expect(runExtraction).toHaveBeenCalledTimes(1); // second waits for the first
  await act(async () => first.resolve(extract(2)));
  await waitFor(() => expect(runExtraction).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.report.version).toBe(3));
});

it("does not extract after a failed ASR or a flagged utterance", async () => {
  uploadUtterance
    .mockResolvedValueOnce(utt(1, { asr_status: "failed", asr_text: null, error_code: "asr_failed" }))
    .mockResolvedValueOnce(utt(2, { included: false, no_speech_flag: true }));
  const { result } = renderHook(() => useDictationFlow(initial));
  act(() => result.current.onRecorded(rec));
  await waitFor(() => expect(result.current.rows[0].state).toBe("done"));
  act(() => result.current.onRecorded(rec));
  await waitFor(() => expect(result.current.rows[1].state).toBe("done"));
  expect(runExtraction).not.toHaveBeenCalled();
  expect(result.current.rows[0].utterance?.asr_status).toBe("failed");
});

it("keeps the report and shows the stale flag when extraction rejects, then recovers", async () => {
  uploadUtterance.mockResolvedValue(utt(1));
  runExtraction
    .mockRejectedValueOnce(new ApiError("network_error", "x", 0))
    .mockResolvedValueOnce(extract(2));
  const { result } = renderHook(() => useDictationFlow(initial));
  act(() => result.current.onRecorded(rec));
  await waitFor(() => expect(result.current.reportStale).toBe(true));
  expect(result.current.report.version).toBe(1);
  act(() => result.current.retryExtraction());
  await waitFor(() => expect(result.current.reportStale).toBe(false));
  expect(result.current.report.version).toBe(2);
});

it.each(["failed_provider", "failed_schema", "discarded_stale"])(
  "outcome %s sets the stale flag and keeps the partial report",
  async (outcome) => {
    uploadUtterance.mockResolvedValue(utt(1));
    runExtraction.mockResolvedValue(extract(2, outcome));
    const { result } = renderHook(() => useDictationFlow(initial));
    act(() => result.current.onRecorded(rec));
    await waitFor(() => expect(result.current.reportStale).toBe(true));
    expect(result.current.report.version).toBe(2);
  },
);

it("goes recognizing -> updating -> idle", async () => {
  const up = deferred<unknown>();
  const ex = deferred<ExtractResponse>();
  uploadUtterance.mockReturnValue(up.promise);
  runExtraction.mockReturnValue(ex.promise);
  const { result } = renderHook(() => useDictationFlow(initial));
  expect(result.current.stage).toBe("idle");
  act(() => result.current.onRecorded(rec));
  expect(result.current.stage).toBe("recognizing");
  await act(async () => up.resolve(utt(1)));
  await waitFor(() => expect(result.current.stage).toBe("updating"));
  await act(async () => ex.resolve(extract(2)));
  await waitFor(() => expect(result.current.stage).toBe("idle"));
});

it("continues numbering after the existing utterances", async () => {
  uploadUtterance.mockResolvedValue(utt(8));
  runExtraction.mockResolvedValue(extract(2));
  const withTwo = { ...initial, utterances: [utt(7)] } as unknown as SessionDetail;
  const { result } = renderHook(() => useDictationFlow(withTwo));
  act(() => result.current.onRecorded(rec));
  await waitFor(() => expect(uploadUtterance).toHaveBeenCalled());
  expect(uploadUtterance.mock.calls[0][1]).toBe(8);
});

it("rejected values load from the session detail", () => {
  const stored = [{ field: "lvef", value: 60, quote: "EF 60", utterance_id: "u1", reason: "binding" }];
  const withRejected = { ...initial, rejected: stored } as unknown as SessionDetail;
  const { result } = renderHook(() => useDictationFlow(withRejected));
  expect(result.current.rejected).toEqual(stored);
});
