"use client";

import { useEffect, useRef, useState } from "react";

import { RecorderPanel } from "@/components/recorder/recorder-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getSession, uploadUtterance } from "@/lib/api/client";
import type { SessionDetail } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import type { Recorded } from "@/lib/recorder/use-recorder";
import { UploadQueue } from "@/lib/recorder/upload-queue";

type Load =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; session: SessionDetail };

export function Workspace({ sessionId }: { sessionId: string }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });

  const [attempt, setAttempt] = useState(0);
  const seqRef = useRef(0);
  const queueRef = useRef<UploadQueue | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSession(sessionId).then(
      (session) => {
        if (!cancelled) setLoad({ kind: "ready", session });
      },
      (error) => {
        if (cancelled) return;
        setLoad({
          kind: "error",
          message: error instanceof ApiError ? error.message_vi : "Không tải được phiên.",
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [sessionId, attempt]);

  function onRecorded(recorded: Recorded) {
    if (load.kind !== "ready") return;
    queueRef.current ??= new UploadQueue((item) => uploadUtterance(sessionId, item.seq, item.blob));
    if (seqRef.current === 0) {
      seqRef.current = Math.max(0, ...load.session.utterances.map((u) => u.seq));
    }
    seqRef.current += 1;
    queueRef.current.enqueue({
      seq: seqRef.current,
      blob: recorded.blob,
      durationMs: recorded.durationMs,
    });
  }

  function reload() {
    setLoad({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  if (load.kind === "loading") {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="mt-6 h-64 w-full" />
      </div>
    );
  }
  if (load.kind === "error") {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6">
        <Alert variant="destructive">
          <AlertDescription>{load.message}</AlertDescription>
        </Alert>
        <Button className="mt-4" variant="outline" onClick={reload}>
          Thử lại
        </Button>
      </div>
    );
  }

  const { section_i, exam_date } = load.session.report.state;
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-xl font-semibold">{section_i.patient_name}</h1>
        <span className="text-sm text-muted-foreground">Mã: {section_i.patient_code}</span>
        <span className="text-sm text-muted-foreground">
          Ngày thực hiện: {formatDate(exam_date)}
        </span>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Ghi âm</CardTitle>
          </CardHeader>
          <CardContent>
            <RecorderPanel onRecorded={onRecorded} stage="idle" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Báo cáo</CardTitle>
          </CardHeader>
          <CardContent />
        </Card>
      </div>
    </div>
  );
}
