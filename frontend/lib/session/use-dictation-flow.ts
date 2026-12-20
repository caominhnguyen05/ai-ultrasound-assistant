"use client";

import { useCallback, useRef, useState } from "react";

import { runExtraction, uploadUtterance } from "@/lib/api/client";
import type { RejectedOut, ReportOut, SessionDetail, UtteranceOut } from "@/lib/api/types";
import type { Recorded } from "@/lib/recorder/use-recorder";
import { UploadQueue, type QueueStatus } from "@/lib/recorder/upload-queue";

export type RowState = "queued" | "uploading" | "retrying" | "upload_failed" | "done";
export type UtteranceRow = { seq: number; state: RowState; utterance?: UtteranceOut };
export type Stage = "idle" | "recognizing" | "updating";

const ROW_STATE: Record<QueueStatus, RowState> = {
  queued: "queued",
  uploading: "uploading",
  retrying: "retrying",
  failed: "upload_failed",
  done: "done",
};

function initiallyStale(session: SessionDetail): boolean {
  const basis = new Set(session.report.utterance_basis);
  return session.utterances.some(
    (u) => u.asr_status === "done" && u.included && (u.asr_text ?? "").trim() !== "" && !basis.has(u.id),
  );
}

export function useDictationFlow(initial: SessionDetail) {
  const sessionId = initial.id;
  const [rows, setRows] = useState<UtteranceRow[]>(() =>
    initial.utterances.map((u) => ({ seq: u.seq, state: "done" as const, utterance: u })),
  );
  const [report, setReport] = useState<ReportOut>(initial.report);
  const [rejected, setRejected] = useState<RejectedOut[]>(initial.rejected ?? []);
  const [pending, setPending] = useState(0);
  const [reportStale, setReportStale] = useState(() => initiallyStale(initial));
  const seqRef = useRef(Math.max(0, ...initial.utterances.map((u) => u.seq)));
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const queueRef = useRef<UploadQueue | null>(null);

  // Extractions run one after another so two requests never overlap.
  const scheduleExtraction = useCallback(() => {
    setPending((n) => n + 1);
    chainRef.current = chainRef.current.then(async () => {
      try {
        const result = await runExtraction(sessionId);
        // D69: a failed utterance does not block the others, so the returned report always
        // reflects the latest progress; the stale flag says some utterance still needs a retry.
        setReport(result.report);
        setRejected(result.rejected);
        setReportStale(result.outcome !== "applied" && result.outcome !== "noop");
      } catch {
        setReportStale(true);
      } finally {
        setPending((n) => n - 1);
      }
    });
  }, [sessionId]);

  const getQueue = useCallback((): UploadQueue => {
    queueRef.current ??= new UploadQueue((item) => uploadUtterance(sessionId, item.seq, item.blob), {
      onChange: (seq, status, result) => {
        setRows((current) =>
          current.map((r) =>
            r.seq === seq ? { seq, state: ROW_STATE[status], utterance: result ?? r.utterance } : r,
          ),
        );
        if (status === "done" && result && result.asr_status === "done" && result.included) {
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

  const uploading = rows.some((r) => ["queued", "uploading", "retrying"].includes(r.state));
  const stage: Stage = uploading ? "recognizing" : pending > 0 ? "updating" : "idle";

  return {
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
