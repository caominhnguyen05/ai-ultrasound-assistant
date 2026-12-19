"use client";

import { AudioLines, ChevronDown, CircleCheck, MicOff } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatElapsed } from "@/lib/format";
import type { UtteranceRow } from "@/lib/session/use-dictation-flow";

function Status({ row, onRetryUpload }: { row: UtteranceRow; onRetryUpload: (seq: number) => void }) {
  const u = row.utterance;
  if (row.state === "queued") return <span className="text-sm">Đang chờ tải lên…</span>;
  if (row.state === "uploading") return <span className="text-sm">Đang nhận dạng…</span>;
  if (row.state === "retrying") return <span className="text-sm">Đang thử tải lại…</span>;
  if (row.state === "upload_failed") {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-destructive">Không tải lên được lượt ghi âm này.</p>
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
        <p className="text-sm text-destructive">Không nhận dạng được lượt nói này. Hãy ghi lại.</p>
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
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CircleCheck aria-hidden className="size-3.5 text-emerald-600" />Đã nhận dạng
    </span>
  );
}

function RecordingRow({
  row,
  newest,
  onRetryUpload,
}: {
  row: UtteranceRow;
  newest: boolean;
  onRetryUpload: (seq: number) => void;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState<boolean>();
  const u = row.utterance;
  const transcript = u?.asr_status === "done" && u.asr_text?.trim() ? u.asr_text : null;
  const open = expanded ?? !u?.no_speech_flag;
  const title = (
    <>
      <AudioLines aria-hidden className="size-4.5" />
      <span className="font-semibold tabular-nums">#{row.seq}</span>
      {newest && <Badge variant="secondary">Mới nhất</Badge>}
      <span id={`${id}-duration`} className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">
        {u?.duration_ms != null && formatElapsed(u.duration_ms)}
      </span>
    </>
  );

  return (
    <li className="min-w-0 border-b py-2 last:border-0 last:pb-0">
      {transcript ? (
        <Button
          variant="ghost"
          className="h-11 w-full cursor-pointer gap-2 px-2 aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
          aria-expanded={open}
          aria-controls={id}
          aria-describedby={u?.duration_ms != null ? `${id}-duration` : undefined}
          aria-label={`${open ? "Thu gọn" : "Mở"} bản chép lời lượt #${row.seq}`}
          onClick={() => setExpanded(!open)}
        >
          {title}
          <ChevronDown
            aria-hidden
            className="size-4.5 text-muted-foreground group-aria-expanded/button:rotate-180 motion-safe:transition-transform"
          />
        </Button>
      ) : (
        <div className="flex h-11 items-center gap-2 px-2">{title}</div>
      )}
      <div className="grid gap-2 px-2 pb-2">
        {transcript && (
          <p id={id} hidden={!open} className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {transcript}
          </p>
        )}
        <Status row={row} onRetryUpload={onRetryUpload} />
      </div>
    </li>
  );
}

export function UtteranceList({
  rows,
  onRetryUpload,
}: {
  rows: UtteranceRow[];
  onRetryUpload: (seq: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const count = rows.length;
  const newest = Math.max(0, ...rows.map((r) => r.seq));

  // Newest first: keep the top of the list in view when a row is added.
  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = 0;
  }, [count]);

  return (
    <section className="border-t pt-4">
      <h2 className="flex items-center gap-2 font-semibold">
        Lịch sử ghi âm
        <Badge variant="outline" className="tabular-nums">{count}</Badge>
      </h2>
      {count === 0 ? (
        <p className="py-5 text-center text-sm text-muted-foreground">Chưa có lượt ghi âm.</p>
      ) : (
        <div ref={boxRef} data-testid="utterance-scroll" className="max-h-[28rem] overflow-y-auto">
          <ol>
            {[...rows]
              .sort((a, b) => b.seq - a.seq)
              .map((row) => (
                <RecordingRow
                  key={row.seq}
                  row={row}
                  newest={row.seq === newest}
                  onRetryUpload={onRetryUpload}
                />
              ))}
          </ol>
        </div>
      )}
    </section>
  );
}
