import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const finalizeReport = vi.fn();
const getSession = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return {
    ...actual,
    finalizeReport: (...a: unknown[]) => finalizeReport(...a),
    getSession: (...a: unknown[]) => getSession(...a),
  };
});

import { ApiError } from "@/lib/api/client";
import type { SessionDetail } from "@/lib/api/types";
import { useDictationFlow } from "@/lib/session/use-dictation-flow";

const utt = (seq: number, over: Record<string, unknown> = {}) => ({
  id: `u${seq}`, seq, asr_status: "done", asr_text: "LVIDd 48 mm", included: true,
  no_speech_flag: false, error_code: null, created_at: "2026-12-21T00:00:00Z", ...over,
});

function session(over: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) {
  return {
    id: "s1",
    created_at: "2026-12-21T00:00:00Z",
    utterances: [utt(1)],
    exports: [],
    report: {
      version: 2,
      exported_version: null,
      utterance_basis: ["u1"],
      state: {
        section_i: { patient_name: "A", patient_code: "1" },
        exam_date: "2026-12-21",
        fields: { lvidd: { value: 48, unit: "mm", status: "recorded" }, ...fields },
      },
    },
    ...over,
  } as unknown as SessionDetail;
}

const exp = (id: string, version: number) =>
  ({ id, version, created_at: "2026-12-21T01:00:00Z", filename: `f_v${version}.docx` });

beforeEach(() => {
  finalizeReport.mockReset();
  getSession.mockReset();
});

it("reports no blocker for a synced, saved report", () => {
  const { result } = renderHook(() => useDictationFlow(session()));
  expect(result.current.blockers).toEqual({
    conflicts: [], stale: false, processing: false, failed: false, saving: false, unsaved: [],
  });
});

it("names each blocker", () => {
  const conflict = renderHook(() => useDictationFlow(session({}, {
    lvef: { value: 60, status: "recorded", conflict: [{ value: 55, status: "recorded" }] },
  })));
  expect(conflict.result.current.blockers.conflicts).toEqual([
    { key: "lvef", label: "Phân suất tống máu thất trái" },
  ]);
  const pending = renderHook(() => useDictationFlow(session({
    utterances: [utt(1), utt(2, { asr_status: "pending", asr_text: null })],
  })));
  expect(pending.result.current.blockers.processing).toBe(true);
  const failed = renderHook(() => useDictationFlow(session({
    utterances: [utt(1), utt(2, { asr_status: "failed", asr_text: null })],
  })));
  expect(failed.result.current.blockers.failed).toBe(true);
  const excluded = renderHook(() => useDictationFlow(session({
    utterances: [utt(1), utt(2, { asr_status: "failed", asr_text: null, included: false })],
  })));
  expect(excluded.result.current.blockers.failed).toBe(false);
  const stale = renderHook(() => useDictationFlow(session({ utterances: [utt(1), utt(2)] })));
  expect(stale.result.current.blockers.stale).toBe(true);
});

it("lists an unsaved edit by field, not as saving", () => {
  const { result } = renderHook(() => useDictationFlow(session()));
  act(() => result.current.edits.edit("lvidd", { value: "50" }));
  expect(result.current.blockers.unsaved).toEqual([
    { key: "lvidd", label: "Đường kính thất trái cuối tâm trương" },
  ]);
  expect(result.current.blockers.saving).toBe(false);
  act(() => result.current.edits.invalid("lvidd", "Nhập một số hợp lệ."));
  expect(result.current.blockers.unsaved.map((f) => f.key)).toEqual(["lvidd"]);
  expect(result.current.blockers.saving).toBe(false);
});

it("finalize stores the export and the exported version once", async () => {
  const first = exp("e1", 2);
  finalizeReport.mockResolvedValue({ export: first, report: { ...session().report, exported_version: 2 } });
  const { result } = renderHook(() => useDictationFlow(session()));
  let returned;
  await act(async () => { returned = await result.current.finalize(true); });
  expect(returned).toEqual(first);
  expect(finalizeReport).toHaveBeenCalledWith("s1", { expected_version: 2, blank_fields_acknowledged: true });
  expect(result.current.report.exported_version).toBe(2);
  await act(async () => { await result.current.finalize(true); });
  expect(result.current.exports).toEqual([first]);
});

it("keeps the exports from the session, newest first", () => {
  const { result } = renderHook(() => useDictationFlow(session({ exports: [exp("e2", 3), exp("e1", 2)] })));
  expect(result.current.exports.map((e) => e.id)).toEqual(["e2", "e1"]);
});

it("refreshes on a 409 and rethrows", async () => {
  finalizeReport.mockRejectedValue(new ApiError("stale_version", "Báo cáo đã cập nhật.", 409));
  getSession.mockResolvedValue(session({ exports: [exp("e9", 3)] }));
  const { result } = renderHook(() => useDictationFlow(session()));
  let error: unknown;
  await act(async () => { error = await result.current.finalize(true).catch((e) => e); });
  expect(error).toMatchObject({ code: "stale_version" });
  expect(getSession).toHaveBeenCalledWith("s1");
  expect(result.current.exports.map((e) => e.id)).toEqual(["e9"]);
});
