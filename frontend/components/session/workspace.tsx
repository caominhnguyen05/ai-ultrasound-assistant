"use client";

import { useEffect, useState } from "react";

import { HistoryLink } from "@/components/common/history-link";
import { ExportsMenu } from "@/components/exports/exports-menu";
import { FinalizeDialog } from "@/components/finalize/finalize-dialog";
import { PageContainer } from "@/components/layout/page-container";
import { ReportPanel } from "@/components/report-form/report-panel";
import { RecorderPanel } from "@/components/recorder/recorder-panel";
import { UtteranceList, type PlaybackSelection } from "@/components/utterances/utterance-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PatientBar } from "@/components/session/patient-bar";
import { StatusBadge } from "@/components/session/status-badge";
import { WORKSPACE_GRID, WorkspaceSkeleton } from "@/components/session/workspace-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, exportDownloadUrl, getSession } from "@/lib/api/client";
import type { ExportOut, SessionDetail } from "@/lib/api/types";
import { startDownload } from "@/lib/download";
import { formatDate } from "@/lib/format";
import { sessionStatus } from "@/lib/session/finalize";
import { useDictationFlow } from "@/lib/session/use-dictation-flow";

type Load =
  | { kind: "loading" }
  | { kind: "error"; message: string; missing?: boolean }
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
        // Loading sends only the id from the address, so a rejected request means that id names no session.
        const missing = error instanceof ApiError
          && (error.code === "session_not_found" || error.code === "validation_error");
        setLoad({
          kind: "error",
          message: missing ? "Không tìm thấy phiên."
            : error instanceof ApiError ? error.message_vi : "Không tải được phiên.",
          // Retrying cannot bring back a session that is not there.
          missing,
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
    return <WorkspaceSkeleton />;
  }
  if (load.kind === "error") {
    return (
      <PageContainer className="py-6">
        <Alert variant="destructive">
          <AlertDescription>{load.message}</AlertDescription>
        </Alert>
        <div className="mt-4 flex flex-wrap gap-2">
          {!load.missing && (
            <Button className="min-h-10" variant="outline" onClick={reload}>
              Thử lại
            </Button>
          )}
          <HistoryLink />
        </div>
      </PageContainer>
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
  function download(exported: ExportOut) {
    const url = exportDownloadUrl(session.id, exported.id);
    if (url) startDownload(url);
  }
  const status = sessionStatus(flow.report);
  const [barHeight, setBarHeight] = useState(0);
  return (
    <PageContainer className="flex flex-col gap-4 py-6">
      <PatientBar onHeight={setBarHeight}>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <h1 className="text-xl font-semibold">{section_i.patient_name}</h1>
          <span className="text-sm text-muted-foreground">Mã: {section_i.patient_code}</span>
          <span className="text-sm text-muted-foreground">
            Ngày thực hiện: {formatDate(exam_date)}
          </span>
          <StatusBadge status={status} className="self-center" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportsMenu sessionId={session.id} exports={flow.exports} currentVersion={flow.report.version} />
          <FinalizeDialog report={flow.report} blockers={flow.blockers}
            onFinalize={flow.finalize} onDone={download} />
        </div>
      </PatientBar>
      {/* Inside the grid "the header" is the app header plus the patient bar, so the recorder card,
          the report tabs and section jumps all stop below both. 3.5rem is the app header. */}
      <div className={WORKSPACE_GRID}
        style={barHeight ? ({ "--app-header-h": `calc(3.5rem + ${barHeight + 8}px)` } as React.CSSProperties) : undefined}>
        <Card className="min-w-0 self-start gap-0 lg:sticky lg:top-[calc(var(--app-header-h)+0.75rem)] lg:max-h-[max(24rem,calc(100dvh-var(--app-header-h)-1.5rem))]">
          <RecorderPanel onRecorded={flow.onRecorded} stage={flow.stage} />
          <CardContent className="flex min-h-0 flex-1 flex-col gap-2 border-t pt-4">
            <UtteranceList rows={flow.rows} sessionId={session.id} playback={playback}
              onPlay={playEvidence} onRetryUpload={flow.retryUpload}
              actions={{ toggle: flow.changeInclusion, retry: flow.retryRecognition, busy: flow.action }} />
            {flow.actionError && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{flow.actionError}</p>}
          </CardContent>
        </Card>
        <Card className="min-w-0 overflow-visible pt-0">
          <ReportPanel
            edits={flow.edits}
            saveStatus={flow.edits.status}
            report={flow.report}
            rejected={flow.rejected}
            stale={flow.reportStale}
            busy={flow.stage !== "idle"}
            seqById={seqById}
            onPlay={playEvidence}
            onRetry={flow.retryExtraction}
          />
        </Card>
      </div>
    </PageContainer>
  );
}
