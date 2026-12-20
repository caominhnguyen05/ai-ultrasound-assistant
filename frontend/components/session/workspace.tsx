"use client";

import { useEffect, useState } from "react";

import { ReportPanel } from "@/components/report-form/report-panel";
import { RecorderPanel } from "@/components/recorder/recorder-panel";
import { UtteranceList, type PlaybackSelection } from "@/components/utterances/utterance-list";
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
  return <SessionWorkspace key={sessionId} sessionId={sessionId} />;
}

function SessionWorkspace({ sessionId }: { sessionId: string }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSession(sessionId).then(
      (session) => {
        if (cancelled) return;
        if (session.id !== sessionId) setLoad({ kind: "error", message: "Phiên không khớp." });
        else setLoad({ kind: "ready", session });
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

  return <ReadyWorkspace key={load.session.id} session={load.session} />;
}

function ReadyWorkspace({ session }: { session: SessionDetail }) {
  const flow = useDictationFlow(session);
  const [playback, setPlayback] = useState<(PlaybackSelection & { request: number }) | null>(null);
  const { section_i, exam_date } = flow.report.state;
  const seqById = Object.fromEntries(
    flow.rows.flatMap((r) => (r.utterance ? [[r.utterance.id, r.seq] as const] : [])),
  );
  function playEvidence(selection: PlaybackSelection) {
    setPlayback((current) => ({ ...selection, request: (current?.request ?? 0) + 1 }));
  }
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-xl font-semibold">{section_i.patient_name}</h1>
        <span className="text-sm text-muted-foreground">Mã: {section_i.patient_code}</span>
        <span className="text-sm text-muted-foreground">
          Ngày thực hiện: {formatDate(exam_date)}
        </span>
      </header>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="min-w-0 self-start gap-0 lg:sticky lg:top-3">
          <RecorderPanel onRecorded={flow.onRecorded} stage={flow.stage} />
          <CardContent>
            <UtteranceList rows={flow.rows} sessionId={session.id} playback={playback}
              onPlay={playEvidence} onRetryUpload={flow.retryUpload}
              actions={{ toggle: flow.changeInclusion, retry: flow.retryRecognition, busy: flow.action }} />
            {flow.actionError && <p role="alert" className="text-sm text-destructive">{flow.actionError}</p>}
          </CardContent>
        </Card>
        <Card className="min-w-0 overflow-visible pt-0">
          <CardHeader className="sticky top-0 z-10 border-b bg-card py-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Báo cáo</CardTitle>
              <span role="status" className="text-sm text-muted-foreground">{flow.edits.status}</span>
            </div>
          </CardHeader>
          <CardContent>
            <ReportPanel
              edits={flow.edits}
              report={flow.report}
              rejected={flow.rejected}
              stale={flow.reportStale}
              busy={flow.stage !== "idle"}
              seqById={seqById}
              onPlay={playEvidence}
              onRetry={flow.retryExtraction}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
