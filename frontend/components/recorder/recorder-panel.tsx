"use client";

import { useEffect } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { shouldToggleOnKey } from "@/lib/recorder/keys";
import { RECORDER_MESSAGES_VI } from "@/lib/recorder/recorder-machine";
import { useRecorder, type Recorded } from "@/lib/recorder/use-recorder";
import type { Stage } from "@/lib/session/use-dictation-flow";

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function RecorderPanel({
  onRecorded,
  stage,
}: {
  onRecorded: (recorded: Recorded) => void;
  stage: Stage;
}) {
  const { state, level, start, stop } = useRecorder(onRecorded);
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

  let label = "Sẵn sàng";
  if (state.status === "requesting") label = "Đang chờ quyền micro";
  else if (recording) label = `Đang ghi ${formatElapsed(state.elapsedMs)}`;
  else if (state.status === "stopping") label = "Đang dừng";
  else if (stage === "recognizing") label = "Đang nhận dạng";
  else if (stage === "updating") label = "Đang cập nhật báo cáo";

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <Button
          onClick={() => (recording ? stop() : void start())}
          disabled={state.status === "requesting" || state.status === "stopping"}
          variant={recording ? "destructive" : "default"}
        >
          {recording ? "Dừng ghi" : "Bắt đầu ghi"}
        </Button>
        <span className="text-sm" aria-live="polite">
          {label}
        </span>
      </div>
      {recording && <Progress value={Math.round(level * 100)} aria-label="Mức âm thanh" />}
      <p className="text-sm text-muted-foreground">Nhấn Space để bắt đầu/dừng</p>
      {state.status === "error" && state.error && (
        <Alert variant="destructive">
          <AlertDescription>{RECORDER_MESSAGES_VI[state.error]}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
