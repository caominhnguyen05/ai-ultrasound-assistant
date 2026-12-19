"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { pickMimeType } from "./mime";
import {
  initialRecorderState,
  recorderReducer,
  type RecorderErrorKind,
} from "./recorder-machine";

export type Recorded = { blob: Blob; durationMs: number; mime: string };
export type WaveSample = { elapsedMs: number; level: number };
export const WAVE_WINDOW_MS = 8000;
const SAMPLE_MS = 100;

function peakReader(stream: MediaStream, ctx: AudioContext) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  return () => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    return Math.min(1, peak / 64);
  };
}

function errorKind(error: unknown): RecorderErrorKind {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "mic_denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "mic_missing";
  return "recorder_failed";
}

export function useRecorder(onRecorded: (recorded: Recorded) => void) {
  const [state, dispatch] = useReducer(recorderReducer, initialRecorderState);
  const [samples, setSamples] = useState<WaveSample[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const disposedRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  });

  const release = useCallback(() => {
    clearInterval(timerRef.current);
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
      if (disposedRef.current) return;
      setSamples([]);
      onRecordedRef.current({ blob: new Blob(chunks, { type: mime }), durationMs, mime });
      dispatch({ type: "STOPPED" });
    };
    recorder.start();
    dispatch({ type: "PERMISSION_GRANTED" });
    let readPeak: (() => number) | undefined;
    try {
      if (typeof AudioContext !== "undefined") {
        audioCtxRef.current = new AudioContext();
        readPeak = peakReader(stream, audioCtxRef.current);
      }
    } catch {
      // Recording and the time ruler still work without Web Audio.
    }
    timerRef.current = setInterval(() => {
      const elapsedMs = Date.now() - startedAt;
      dispatch({ type: "TICK", elapsedMs });
      if (!readPeak) return;
      const level = readPeak();
      setSamples((prev) => [
        ...prev.filter((s) => s.elapsedMs > elapsedMs - WAVE_WINDOW_MS),
        { elapsedMs, level },
      ]);
    }, SAMPLE_MS);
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
      release();
      const rec = recorderRef.current;
      if (rec && rec.state === "recording") rec.stop();
    };
  }, [release]);

  return { state, samples, start, stop };
}
