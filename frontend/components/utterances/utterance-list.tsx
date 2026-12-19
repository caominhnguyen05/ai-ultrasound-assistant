"use client";

import { useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  return (
    <div className="grid gap-1">
      <p className="text-sm">{u.asr_text}</p>
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">Đã nhận dạng</Badge>
        {u.no_speech_flag && <Badge variant="outline">Có thể không có lời nói</Badge>}
      </div>
    </div>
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

  if (count === 0) {
    return <p className="text-sm text-muted-foreground">Chưa có lượt ghi âm.</p>;
  }
  // A plain overflow container: the shadcn ScrollArea viewport is size-full, which does not
  // scroll when only a max-height is set on its root.
  return (
    <div ref={boxRef} data-testid="utterance-scroll" className="max-h-[28rem] overflow-y-auto pr-1">
      <ol className="grid gap-3">
        {[...rows]
          .sort((a, b) => b.seq - a.seq)
          .map((row) => (
            <li
              key={row.seq}
              className="grid grid-cols-[3rem_1fr_auto] items-start gap-2 rounded-md border p-3"
            >
              <span className="text-sm font-medium">#{row.seq}</span>
              <Status row={row} onRetryUpload={onRetryUpload} />
              {row.seq === newest ? <Badge>Mới nhất</Badge> : <span />}
            </li>
          ))}
      </ol>
    </div>
  );
}
