"use client";

import { useEffect, useState } from "react";

import { ReportPanel } from "@/components/report-form/report-panel";
import { RecorderPanel } from "@/components/recorder/recorder-panel";
import { UtteranceList } from "@/components/utterances/utterance-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getSession } from "@/lib/api/client";
import type { SessionDetail } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { useDictationFlow } from "@/lib/session/use-dictation-flow";

type Load =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; session: SessionDetail };

export function Workspace({ sessionId }: { sessionId: string }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });

  const [attempt, setAttempt] = useState(0);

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

  return <ReadyWorkspace session={load.session} />;
}

function ReadyWorkspace({ session }: { session: SessionDetail }) {
  const flow = useDictationFlow(session);
  const { section_i, exam_date } = session.report.state;
  const seqById = Object.fromEntries(
    flow.rows.flatMap((r) => (r.utterance ? [[r.utterance.id, r.seq] as const] : [])),
  );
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
            <RecorderPanel onRecorded={flow.onRecorded} stage={flow.stage} />
            <div className="mt-4">
              <UtteranceList rows={flow.rows} onRetryUpload={flow.retryUpload} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Báo cáo</CardTitle>
          </CardHeader>
          <CardContent>
            <ReportPanel
              report={flow.report}
              rejected={flow.rejected}
              stale={flow.reportStale}
              busy={flow.stage !== "idle"}
              seqById={seqById}
              onRetry={flow.retryExtraction}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
