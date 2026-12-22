"use client";

import { ChevronDown, MicOff, Play } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { utteranceAudioUrl } from "@/lib/api/client";
import { formatDuration } from "@/lib/format";
import type { UtteranceOut } from "@/lib/api/types";
import type { UtteranceRow } from "@/lib/session/use-dictation-flow";

import { RecordingPlayer } from "./recording-player";

export type PlaybackSelection = { utteranceId: string; quote?: string };
type ActivePlayback = PlaybackSelection & { request: number };

function transcriptMatch(text: string, quote: string) {
  const tokens = quote.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const pattern = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  return new RegExp(pattern, "iu").exec(text);
}

function Status({ row, onRetryUpload }: { row: UtteranceRow; onRetryUpload: (seq: number) => void }) {
  const u = row.utterance;
  if (row.state === "queued") return <span className="text-sm">Đang chờ tải lên…</span>;
  if (row.state === "uploading") return <span className="text-sm">Đang nhận dạng…</span>;
  if (row.state === "retrying") return <span className="text-sm">Đang thử tải lại…</span>;
  if (row.state === "upload_failed") {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-red-800 dark:text-red-300">{row.errorMessage || "Không tải lên được lượt ghi âm này."}</p>
        <Button size="sm" variant="outline" onClick={() => onRetryUpload(row.seq)}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!u || u.asr_status === "pending") return <span className="text-sm">Đang nhận dạng…</span>;
  if (u.asr_status === "failed") {
    return (
      <div className="grid gap-1">
        <Badge variant="destructive">Lỗi nhận dạng</Badge>
        <p className="text-sm text-red-800 dark:text-red-300">{u.error_code === "storage_failed" ? "Không tìm thấy bản ghi âm. Vui lòng ghi lại." : "Không nhận dạng được lượt nói này."}</p>
      </div>
    );
  }
  if (u.no_speech_flag) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-800 dark:text-amber-300">
        <span className="flex items-center gap-1.5">
          <MicOff aria-hidden className="size-3.5" />Có thể không có lời nói
        </span>
        {!u.included && <Badge variant="secondary">Không đưa vào báo cáo</Badge>}
      </div>
    );
  }
  return null;
}

type Actions = {
  toggle: (row: UtteranceOut) => void;
  retry: (row: UtteranceOut) => void;
  busy?: string;
};

function RecordingRow({
  row,
  sessionId,
  playback,
  onPlay,
  onRetryUpload,
  actions,
}: {
  actions?: Actions;
  row: UtteranceRow;
  sessionId: string;
  playback: ActivePlayback | null;
  onPlay: (selection: PlaybackSelection) => void;
  onRetryUpload: (seq: number) => void;
}) {
  const id = useId();
  const rowRef = useRef<HTMLLIElement>(null);
  const [disclosure, setDisclosure] = useState<{ open: boolean; request?: number }>();
  const u = row.utterance;
  const transcript = u?.asr_status === "done" && u.asr_text?.trim() ? u.asr_text : null;
  const canPlay = u && u.asr_status !== "pending" && u.error_code !== "storage_failed";
  const open = disclosure?.request === playback?.request && disclosure
    ? disclosure.open : Boolean(playback?.quote) || !u?.no_speech_flag;
  const match = transcript && playback?.quote ? transcriptMatch(transcript, playback.quote) : null;
  const src = playback ? utteranceAudioUrl(sessionId, playback.utteranceId) : null;

  useEffect(() => {
    if (!playback) return;
    const row = rowRef.current;
    const target = row?.querySelector<HTMLElement>("mark") ?? row;
    target?.focus({ preventScroll: true });
    // The whole card first, so its player shows; then the quote, in case the card is taller than the list.
    row?.scrollIntoView?.({ block: "nearest" });
    if (target !== row) target?.scrollIntoView?.({ block: "nearest" });
  }, [playback]);

  const title = (
    <>
      <span className="font-semibold tabular-nums">Lượt #{row.seq}</span>
      <span id={`${id}-duration`} className="ml-auto text-[13px] font-normal text-panel-muted tabular-nums">
        {u?.duration_ms != null && formatDuration(u.duration_ms)}
      </span>
    </>
  );

  return (
    <li ref={rowRef} tabIndex={-1} data-active={playback ? "true" : undefined}
      className={`min-w-0 scroll-my-1 rounded-lg px-3.5 py-2 ${
        playback ? "bg-white ring-[1.5px] ring-action" : "bg-panel-card"}`}>
      {transcript ? (
        <Button
          variant="ghost"
          className="-mx-2 h-7 w-[calc(100%+1rem)] gap-2.5 px-2 hover:border-transparent hover:bg-action-soft hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-foreground aria-expanded:hover:bg-action-soft"
          aria-expanded={open}
          aria-controls={id}
          aria-describedby={u?.duration_ms != null ? `${id}-duration` : undefined}
          aria-label={`${open ? "Thu gọn" : "Mở"} bản chép lời lượt #${row.seq}`}
          onClick={() => setDisclosure({ open: !open, request: playback?.request })}
        >
          {title}
          <ChevronDown
            aria-hidden
            className="size-4.5 text-panel-muted group-aria-expanded/button:rotate-180 motion-safe:transition-transform"
          />
        </Button>
      ) : (
        <div className="flex h-7 items-center gap-2.5">{title}</div>
      )}
      <div className="grid gap-1">
        {transcript && (
          <p id={id} hidden={!open} className="text-[14.5px] leading-normal whitespace-pre-wrap wrap-anywhere">
            {match ? (
              <>
                {transcript.slice(0, match.index)}
                <mark tabIndex={-1} className="rounded-sm bg-amber-200 px-0.5 text-amber-950 dark:bg-amber-800 dark:text-amber-50">
                  {match[0]}
                </mark>
                {transcript.slice(match.index + match[0].length)}
              </>
            ) : transcript}
          </p>
        )}
        {open && playback?.quote && !match && (
          <blockquote className="border-l-2 border-border pl-2 text-sm wrap-anywhere">
            “{playback.quote}”
          </blockquote>
        )}
        <Status row={row} onRetryUpload={onRetryUpload} />
        {playback && (src ? (
          <RecordingPlayer key={playback.request} src={src} seq={row.seq} />
        ) : (
          <p role="status" className="text-sm text-red-800 dark:text-red-300">Không phát được bản ghi âm.</p>
        ))}
        {/* A collapsed card is title only; failures and excluded recordings keep their actions. */}
        {(open || !transcript || !u?.included) && (
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1">
            {!playback && canPlay && (
              <Button variant="ghost" size="sm"
                className="-mx-2 h-7 gap-1.5 px-2 text-[13px] font-semibold text-action"
                aria-label={`Nghe lại lượt #${row.seq}`}
                onClick={() => onPlay({ utteranceId: u.id })}>
                <Play aria-hidden className="fill-current" /> Nghe lại
              </Button>
            )}
            {actions && u && u.asr_status !== "pending" && (
              <>
                {!u.included && !u.no_speech_flag && <Badge variant="outline">Đã loại khỏi báo cáo</Badge>}
                {u.asr_status === "failed" && canPlay && (
                  <Button size="sm" variant="outline" disabled={Boolean(actions.busy)}
                    onClick={() => actions.retry(u)}>Thử lại</Button>
                )}
                {(u.included || transcript) && (
                  <Button size="sm" variant="ghost"
                    className="h-7 px-0 text-[13px] text-panel-muted hover:border-transparent hover:bg-transparent hover:text-foreground"
                    disabled={Boolean(actions.busy)}
                    onClick={() => {
                      // A recording put back into the report opens, so its text and controls stay in view.
                      if (!u.included) setDisclosure({ open: true, request: playback?.request });
                      actions.toggle(u);
                    }}>
                    {u.included ? "Loại khỏi báo cáo" : "Đưa lại vào báo cáo"}
                  </Button>
                )}
                {actions.busy === u.id && <span role="status" className="text-xs">Đang xử lý…</span>}
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function UtteranceList({
  rows,
  sessionId,
  playback,
  onPlay,
  onRetryUpload,
  actions,
}: {
  actions?: Actions;
  rows: UtteranceRow[];
  sessionId: string;
  playback: ActivePlayback | null;
  onPlay: (selection: PlaybackSelection) => void;
  onRetryUpload: (seq: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const count = rows.length;

  // Let scroll anchoring hold the current evidence in place when newer rows are prepended.
  useEffect(() => {
    const box = boxRef.current;
    if (box && !playback) box.scrollTop = 0;
  }, [count, playback]);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-semibold">
        Lịch sử ghi âm
        <Badge variant="outline" className="bg-white tabular-nums">{count}</Badge>
      </h2>
      {count === 0 ? (
        <p className="py-5 text-center text-sm text-panel-muted">Chưa có lượt ghi âm.</p>
      ) : (
        <div ref={boxRef} data-testid="utterance-scroll" 
          className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-0.5 [scrollbar-color:var(--panel-scrollbar)_transparent] [scrollbar-width:thin] max-lg:max-h-[28rem]">
          <ol className="flex flex-col gap-1.5">
            {[...rows]
              .sort((a, b) => b.seq - a.seq)
              .map((row) => (
                <RecordingRow
                  key={row.seq}
                  actions={actions}
                  row={row}
                  sessionId={sessionId}
                  playback={playback && playback.utteranceId === row.utterance?.id ? playback : null}
                  onPlay={onPlay}
                  onRetryUpload={onRetryUpload}
                />
              ))}
          </ol>
        </div>
      )}
    </section>
  );
}
