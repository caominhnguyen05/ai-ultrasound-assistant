"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { pickMimeType } from "./mime";
import {
  initialRecorderState,
  recorderReducer,
  type RecorderErrorKind,
} from "./recorder-machine";

export type Recorded = { blob: Blob; durationMs: number; mime: string };

function errorKind(error: unknown): RecorderErrorKind {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "mic_denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "mic_missing";
  return "recorder_failed";
}

export function useRecorder(onRecorded: (recorded: Recorded) => void) {
  const [state, dispatch] = useReducer(recorderReducer, initialRecorderState);
  const [recordingStream, setRecordingStream] = useState<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const disposedRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  });

  const release = useCallback(() => {
    clearInterval(timerRef.current);
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    recorderRef.current = null;
  }, []);

  const start = useCallback(async () => {
    dispatch({ type: "RESET" });
    dispatch({ type: "START" });
    const supported =
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined";
    const mime = supported ? pickMimeType((t) => MediaRecorder.isTypeSupported(t)) : null;
    if (!supported || mime === null) {
      dispatch({ type: "PERMISSION_DENIED", kind: "unsupported" });
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      dispatch({ type: "PERMISSION_DENIED", kind: errorKind(error) });
      return;
    }
    if (disposedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current = recorder;
    const startedAt = Date.now();
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      const durationMs = Date.now() - startedAt;
      release();
      if (disposedRef.current) return;
      setRecordingStream(null);
      onRecordedRef.current({ blob: new Blob(chunks, { type: mime }), durationMs, mime });
      dispatch({ type: "STOPPED" });
    };
    recorder.start();
    setRecordingStream(stream);
    dispatch({ type: "PERMISSION_GRANTED" });
    timerRef.current = setInterval(() => {
      dispatch({ type: "TICK", elapsedMs: Date.now() - startedAt });
    }, 100);
  }, [release]);

  const stop = useCallback(() => dispatch({ type: "STOP" }), []);

  // Auto-stop and user stop both pass through the "stopping" state.
  useEffect(() => {
    if (state.status === "stopping" && recorderRef.current?.state === "recording") {
      clearInterval(timerRef.current);
      recorderRef.current.stop();
    }
  }, [state.status]);

  useEffect(() => {
    disposedRef.current = false;
    const onUnload = () => release();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      disposedRef.current = true;
      window.removeEventListener("beforeunload", onUnload);
      const rec = recorderRef.current;
      release();
      if (rec && rec.state === "recording") rec.stop();
    };
  }, [release]);

  return { state, recordingStream, start, stop };
}
