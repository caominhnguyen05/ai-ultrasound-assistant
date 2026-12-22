"use client";

import { LoaderCircle, Mic, Square } from "lucide-react";
import { useEffect } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { PrimaryButton } from "@/components/common/primary-button";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LiveWaveform } from "@/components/ui/live-waveform";
import { formatElapsed } from "@/lib/format";
import { shouldToggleOnKey } from "@/lib/recorder/keys";
import { RECORDER_MESSAGES_VI } from "@/lib/recorder/recorder-machine";
import { useRecorder, type Recorded } from "@/lib/recorder/use-recorder";
import type { Stage } from "@/lib/session/use-dictation-flow";

import { RecordingTimeline } from "./recording-timeline";

export function RecorderPanel({
  onRecorded,
  stage,
}: {
  onRecorded: (recorded: Recorded) => void;
  stage: Stage;
}) {
  const { state, recordingStream, start, stop } = useRecorder(onRecorded);
  const recording = state.status === "recording";

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!shouldToggleOnKey(e)) return;
      e.preventDefault();
      if (recording) stop();
      else if (state.status === "idle" || state.status === "error") void start();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recording, state.status, start, stop]);

  const busy = state.status === "requesting" || state.status === "stopping";
  let label = "";
  if (state.status === "requesting") label = "Đang chờ quyền micro";
  else if (state.status === "stopping") label = "Đang dừng";
  else if (stage === "recognizing") label = "Đang nhận dạng";
  else if (stage === "updating") label = "Đang cập nhật báo cáo";

  return (
    // Tinted to the card's top edge so recording reads as the first thing to do.
    <div className="-mt-(--card-spacing) shrink-0 bg-action-soft py-4">
      {/* Compact while idle; the title and timer appear only while recording. */}
      <CardHeader className={recording ? "flex flex-wrap items-center justify-between gap-x-3" : "sr-only"}>
        <CardTitle>Ghi âm</CardTitle>
        {recording && (
          <span role="timer" aria-label="Thời gian ghi âm" className="flex items-center gap-2 font-semibold tabular-nums">
            <span className="size-2 rounded-full bg-red-500" />
            {formatElapsed(state.elapsedMs)}
          </span>
        )}
      </CardHeader>
      <CardContent>
        <div className={recording ? "flex flex-col items-center gap-3 pt-3" : "flex items-center gap-4"}>
          {recording && recordingStream && (
            <RecordingTimeline elapsedMs={state.elapsedMs}>
              <LiveWaveform active stream={recordingStream} aria-label="Sóng âm từ micro" />
            </RecordingTimeline>
          )}
          <PrimaryButton
            onClick={() => (recording ? stop() : void start())}
            disabled={busy}
            aria-label={recording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
            aria-keyshortcuts="Space"
            className={
              recording
                ? "h-11 cursor-pointer gap-2.5 rounded-full px-6 shadow-sm"
                : "size-16 cursor-pointer rounded-full shadow-[0_0_0_6px_color-mix(in_srgb,var(--action)_15%,transparent)] motion-safe:hover:scale-105 motion-safe:active:scale-95"
            }
          >
            {recording ? (
              <>
                <Square aria-hidden className="size-4 fill-current" />
                Dừng ghi âm
              </>
            ) : (
              <Mic aria-hidden className="size-7.5" />
            )}
          </PrimaryButton>
          <div className={recording ? "grid justify-items-center gap-1" : "grid gap-0.5"}>
            {!recording && <p className="text-[17px] font-bold text-action">Bắt đầu ghi âm</p>}
            <p className="text-sm text-panel-muted">
              {recording ? "Nhấn" : "hoặc nhấn"}{" "}
              <kbd className="rounded-md border bg-background px-1.5 py-0.5 font-sans text-xs font-medium text-foreground/80 shadow-xs">
                Space
              </kbd>{" "}
              {recording && "để dừng"}
            </p>
            <span role="status" className="flex items-center gap-1.5 text-xs text-panel-muted empty:hidden">
              {!recording && label && (
                <>
                  <LoaderCircle aria-hidden className="size-3.5 motion-safe:animate-spin" />
                  {label}
                </>
              )}
            </span>
          </div>
        </div>
        {state.status === "error" && state.error && (
          <Alert variant="destructive" className="mt-3">
            <AlertDescription>{RECORDER_MESSAGES_VI[state.error]}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </div>
  );
}
