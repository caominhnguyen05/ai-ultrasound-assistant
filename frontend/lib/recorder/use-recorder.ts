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
  const [level, setLevel] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timersRef = useRef<{ tick?: ReturnType<typeof setInterval>; level?: ReturnType<typeof setInterval> }>({});
  const audioCtxRef = useRef<AudioContext | null>(null);
  const disposedRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  });

  const release = useCallback(() => {
    clearInterval(timersRef.current.tick);
    clearInterval(timersRef.current.level);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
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
    streamRef.current = stream;
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current = recorder;
    const startedAt = Date.now();
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      const durationMs = Date.now() - startedAt;
      release();
      recorderRef.current = null;
      setLevel(0);
      if (disposedRef.current) return;
      onRecordedRef.current({ blob: new Blob(chunks, { type: mime }), durationMs, mime });
      dispatch({ type: "STOPPED" });
    };
    recorder.start();
    dispatch({ type: "PERMISSION_GRANTED" });
    timersRef.current.tick = setInterval(
      () => dispatch({ type: "TICK", elapsedMs: Date.now() - startedAt }),
      250,
    );
    const Ctx = typeof AudioContext !== "undefined" ? AudioContext : undefined;
    if (Ctx) {
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      timersRef.current.level = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
      }, 100);
    }
  }, [release]);

  const stop = useCallback(() => dispatch({ type: "STOP" }), []);

  // Auto-stop and user stop both pass through the "stopping" state.
  useEffect(() => {
    if (state.status === "stopping" && recorderRef.current?.state === "recording") {
      clearInterval(timersRef.current.tick);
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
      release();
      const rec = recorderRef.current;
      if (rec && rec.state === "recording") rec.stop();
    };
  }, [release]);

  return { state, level, start, stop };
}
