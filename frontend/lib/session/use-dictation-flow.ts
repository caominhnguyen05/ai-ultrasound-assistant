"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  ApiError, finalizeReport, getSession, retryAsr, runExtraction, setInclusion, uploadUtterance,
} from "@/lib/api/client";
import type { ExportOut, RejectedOut, ReportOut, SessionDetail, UtteranceOut } from "@/lib/api/types";
import { conflictFields, type FieldRef } from "./finalize";
import { fieldLabel } from "./labels";
import { useReportEdits } from "./use-report-edits";
import type { Recorded } from "@/lib/recorder/use-recorder";
import { UploadQueue, type QueueStatus } from "@/lib/recorder/upload-queue";

export type RowState = "queued" | "uploading" | "retrying" | "upload_failed" | "done";
export type UtteranceRow = { seq: number; state: RowState; utterance?: UtteranceOut; errorMessage?: string };
export type Stage = "idle" | "recognizing" | "updating";
export type Blockers = {
  conflicts: FieldRef[];
  stale: boolean;
  processing: boolean;
  failed: boolean;
  /** A save request is in flight. */
  saving: boolean;
  /** Drafts not saved: still being typed, invalid, or their save failed. */
  unsaved: FieldRef[];
};

const ROW_STATE: Record<QueueStatus, RowState> = {
  queued: "queued",
  uploading: "uploading",
  retrying: "retrying",
  failed: "upload_failed",
  done: "done",
};

function eligible(u: UtteranceOut) {
  return u.included && u.asr_status === "done" && Boolean(u.asr_text?.trim());
}

function incomplete(rows: UtteranceRow[], report: ReportOut) {
  const included = rows.flatMap((r) => r.utterance && eligible(r.utterance) ? [r.utterance.id] : []);
  const basis = new Set(report.utterance_basis);
  return included.length !== basis.size || included.some((id) => !basis.has(id));
}

export function useDictationFlow(initial: SessionDetail) {
  const sessionId = initial.id;
  const [rows, setRows] = useState<UtteranceRow[]>(() =>
    initial.utterances.map((u) => ({ seq: u.seq, state: "done" as const, utterance: u })),
  );
  const [report, setReport] = useState<ReportOut>(initial.report);
  const [rejected, setRejected] = useState<RejectedOut[]>(initial.rejected ?? []);
  const [exports, setExports] = useState<ExportOut[]>(initial.exports ?? []);
  const [pending, setPending] = useState(0);
  const [failed, setReportStale] = useState(false);
  const latest = useRef(initial.report);
  const writes = useRef(Promise.resolve());
  const [action, setAction] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const seqRef = useRef(Math.max(0, ...initial.utterances.map((u) => u.seq)));
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const queueRef = useRef<UploadQueue | null>(null);

  const accept = useCallback((next: ReportOut) => {
    if (next.version < latest.current.version) return false;
    latest.current = next;
    setReport(next);
    return true;
  }, []);

  const sync = useCallback((detail: SessionDetail) => {
    if (detail.id !== sessionId || !accept(detail.report)) return;
    setRejected(detail.rejected ?? []);
    setExports(detail.exports ?? []);
    setRows((current) => current.map((r) => {
      const next = detail.utterances.find((u) => u.id === r.utterance?.id);
      return next && !(next.asr_status === "pending" && r.utterance?.asr_status === "done")
        ? { ...r, utterance: next } : r;
    }));
    setReportStale(false);
  }, [accept, sessionId]);

  function enqueue(write: () => Promise<void>) {
    writes.current = writes.current.then(write, write);
  }

  async function refresh() {
    sync(await getSession(sessionId));
  }

  const edits = useReportEdits(sessionId, { accept, enqueue, refresh, current: () => latest.current });

  // Extractions run one after another so two requests never overlap.
  const scheduleExtraction = useCallback(() => {
    setPending((n) => n + 1);
    chainRef.current = chainRef.current.then(async () => {
      try {
        const result = await runExtraction(sessionId);
        // D69: a failed utterance does not block the others, so the returned report always
        // reflects the latest progress; the stale flag says some utterance still needs a retry.
        if (!accept(result.report)) return;
        setRejected(result.rejected);
        setReportStale(result.outcome !== "applied" && result.outcome !== "noop");
      } catch {
        setReportStale(true);
      } finally {
        setPending((n) => n - 1);
      }
    });
  }, [sessionId, accept]);

  // A reload or request timeout can leave a retry running on the server.
  const pendingIds = rows.filter((r) => r.utterance?.asr_status === "pending")
    .map((r) => r.utterance!.id).join(",");
  useEffect(() => {
    if (!pendingIds) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const ids = new Set(pendingIds.split(","));
    async function poll() {
      try {
        const detail = await getSession(sessionId);
        if (cancelled || detail.id !== sessionId) return;
        sync(detail);
        if (detail.utterances.some((u) => ids.has(u.id) && eligible(u)
          && !detail.report.utterance_basis.includes(u.id))) scheduleExtraction();
      } catch {
        // Try again while the row is still pending.
      }
      if (!cancelled) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pendingIds, scheduleExtraction, sessionId, sync]);

  const getQueue = useCallback((): UploadQueue => {
    queueRef.current ??= new UploadQueue((item) => uploadUtterance(sessionId, item.seq, item.blob), {
      onChange: (seq, status, result, error) => {
        setRows((current) =>
          current.map((r) =>
            r.seq === seq ? { seq, state: ROW_STATE[status], utterance: result ?? r.utterance, errorMessage: error instanceof ApiError && error.fromServer ? error.message_vi : undefined } : r,
          ),
        );
        if (status === "done" && result && eligible(result)) {
          scheduleExtraction();
        }
      },
    });
    return queueRef.current;
  }, [sessionId, scheduleExtraction]);

  const onRecorded = useCallback(
    (recorded: Recorded) => {
      seqRef.current += 1;
      const seq = seqRef.current;
      setRows((current) => [...current, { seq, state: "queued" }]);
      getQueue().enqueue({ seq, blob: recorded.blob, durationMs: recorded.durationMs });
    },
    [getQueue],
  );

  const retryUpload = useCallback((seq: number) => queueRef.current?.retry(seq), []);

  function changeInclusion(u: UtteranceOut) {
    setAction(u.id);
    setActionError(undefined);
    enqueue(async () => {
      try {
        const detail = await setInclusion(sessionId, u.id, {
          expected_version: latest.current.version, included: !u.included,
        });
        sync(detail);
        if (!u.included && !detail.report.utterance_basis.includes(u.id)) scheduleExtraction();
      } catch (error) {
        setActionError(error instanceof ApiError ? error.message_vi : "Không cập nhật được lượt ghi âm.");
        try { await refresh(); } catch { /* The action remains available. */ }
      } finally {
        setAction(undefined);
      }
    });
  }

  async function retryRecognition(u: UtteranceOut) {
    setAction(u.id);
    setActionError(undefined);
    try {
      const next = await retryAsr(sessionId, u.id);
      setRows((current) => current.map((r) => r.utterance?.id === u.id ? { ...r, utterance: next } : r));
      if (eligible(next)) scheduleExtraction();
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message_vi : "Không nhận dạng được lượt ghi âm.");
      try { await refresh(); } catch { /* The action remains available. */ }
    } finally {
      setAction(undefined);
    }
  }

  const uploading = rows.some((r) => ["queued", "uploading", "retrying"].includes(r.state));
  const stage: Stage = uploading ? "recognizing" : pending > 0 ? "updating" : "idle";

  const reportStale = failed || (stage === "idle" && incomplete(rows, report));
  const included = rows.flatMap((r) => (r.utterance?.included ? [r.utterance] : []));
  const blockers: Blockers = {
    conflicts: conflictFields(report),
    stale: reportStale,
    processing: stage !== "idle" || included.some((u) => u.asr_status === "pending"),
    failed: rows.some((r) => r.state === "upload_failed") || included.some((u) => u.asr_status === "failed"),
    saving: Object.values(edits.drafts).some((d) => d.phase === "saving") || Boolean(action),
    unsaved: Object.entries(edits.drafts).flatMap(([key, d]) =>
      d.phase === "saving" ? [] : [{ key, label: fieldLabel(key) }]),
  };

  // Server checks decide (SPEC §6); a 409 means the client view was out of date.
  async function finalize(acknowledged: boolean): Promise<ExportOut> {
    try {
      const result = await finalizeReport(sessionId, {
        expected_version: latest.current.version, blank_fields_acknowledged: acknowledged,
      });
      accept(result.report);
      setExports((current) => current.some((e) => e.id === result.export.id)
        ? current : [result.export, ...current]);
      return result.export;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try { await refresh(); } catch { /* The dialog shows the original error. */ }
      }
      throw error;
    }
  }

  return {
    edits, blockers, exports, finalize, action, actionError, changeInclusion, retryRecognition,
    rows,
    report,
    rejected,
    stage,
    reportStale,
    onRecorded,
    retryUpload,
    retryExtraction: scheduleExtraction,
  };
}
