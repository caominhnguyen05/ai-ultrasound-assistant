import { useEffect, useRef, useState } from "react";

import { ApiError, patchReport } from "@/lib/api/client";
import type { ReportChange, ReportOut } from "@/lib/api/types";

export type InputValue = { value: string | string[]; detail?: string };
type Draft = InputValue & {
  phase: "editing" | "saving" | "failed";
  message?: string;
  change?: ReportChange;
  base: ReportOut;
};

export type ReportWrites = {
  current: () => ReportOut;
  accept: (report: ReportOut) => boolean;
  refresh: () => Promise<void>;
  enqueue: (write: () => Promise<void>) => void;
};

const stale = "Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.";

function target(report: ReportOut, change: ReportChange) {
  const { section_i, notes, fields } = report.state;
  if (change.op === "patient") return section_i[change.field as keyof typeof section_i];
  if (change.op === "note") return notes?.[change.field];
  return fields[change.field];
}

// The workspace is keyed by session. Each request owns exactly one draft revision.
export function useReportEdits(id: string, writes: ReportWrites) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const latest = useRef<Record<string, Draft>>({});
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(0);
  const unsaved = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function update(key: string, next?: Draft) {
    const copy = { ...latest.current };
    if (next) copy[key] = next;
    else delete copy[key];
    latest.current = copy;
    setDrafts(copy);
  }

  function edit(key: string, input: InputValue) {
    const old = latest.current[key];
    const base = old?.phase === "editing" ? old.base : writes.current();
    update(key, { ...input, base, phase: "editing" });
  }

  function invalid(key: string, message: string) {
    const old = latest.current[key];
    if (old) update(key, { ...old, phase: "failed", message, change: undefined });
  }

  function commit(change: ReportChange, input: InputValue) {
    const key = change.field;
    const old = latest.current[key];
    if (old?.phase === "saving" && JSON.stringify(old.change) === JSON.stringify(change)) return;
    const base = old?.phase === "editing" ? old.base : writes.current();
    const sent: Draft = { ...input, base, phase: "saving", change };
    update(key, sent);
    setPending((n) => n + 1);
    writes.enqueue(async () => {
      try {
        const now = writes.current();
        // A newly arrived dictated suggestion must be reviewed before accepting it.
        const after = now.state.fields[key];
        const needsReview = change.op === "resolve" || after?.conflict || after?.source === "dictation";
        if (now.version !== base.version && needsReview &&
            JSON.stringify(target(now, change)) !== JSON.stringify(target(base, change))) {
          throw new ApiError("stale_version", stale, 409);
        }
        const result = await patchReport(id, { expected_version: now.version, changes: [change] });
        writes.accept(result);
        if (latest.current[key] === sent) {
          update(key);
          setSaved(true);
        }
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 409 || !status || status >= 500) {
          try { await writes.refresh(); } catch { /* Preserve the draft for an explicit retry. */ }
        }
        if (latest.current[key] === sent) {
          const message = status === 409 ? stale
            : error instanceof ApiError ? error.message_vi : "Không lưu được thay đổi.";
          update(key, { ...sent, message, phase: "failed",
            change: change.op === "resolve" ? undefined : change });
        }
      } finally {
        setPending((n) => n - 1);
      }
    });
  }

  function retry(key: string) {
    const failed = latest.current[key];
    if (failed?.change) commit(failed.change, { value: failed.value, detail: failed.detail });
  }

  const status = pending ? "Đang lưu…" : unsaved ? "Chưa lưu" : saved ? "Đã lưu" : "";
  return { drafts, edit, invalid, commit, retry, discard: (key: string) => update(key), status, unsaved };
}

export type ReportEdits = ReturnType<typeof useReportEdits>;
