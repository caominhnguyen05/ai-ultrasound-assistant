import { Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PlaybackSelection } from "@/components/utterances/utterance-list";
import type { FieldValue } from "@/lib/api/types";
import { formatFieldValue, type FieldMeta } from "@/lib/session/labels";
import type { ReportEdits } from "@/lib/session/use-report-edits";

import { inputFor } from "./field-editor";

/** "Nghe lượt" buttons: a clear blue hover, also on a hovered table row. */
export const LISTEN_BUTTON =
  "cursor-pointer hover:border-action hover:bg-action-soft hover:text-action";

export function FieldConflict({ field, meta, edits, onPlay, seqById }: {
  field: FieldValue; meta: FieldMeta; edits: ReportEdits;
  onPlay: (selection: PlaybackSelection) => void; seqById: Record<string, number>;
}) {
  const alternative = field.conflict?.[0];
  if (!alternative) return null;
  function display(item: FieldValue) {
    if (item.status === "not_assessed") return "Không đánh giá";
    if (item.value == null) return "Để trống";
    if (item.warnings?.includes("unit_missing")) return String(item.value) + " (thiếu đơn vị)";
    return formatFieldValue(item, meta);
  }
  const resolve = (choice: "keep_manual" | "use_dictation") =>
    edits.commit({ op: "resolve", field: meta.key, choice }, inputFor(meta, field));
  const saving = edits.drafts[meta.key]?.phase === "saving";
  return (
    <div role="group" aria-label={"Đối chiếu " + meta.label_vi}
      className="mt-1 grid w-full gap-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-950 dark:bg-amber-950 dark:text-amber-50">
      <p>Giá trị nhập tay: <strong>{display(field)}</strong></p>
      <p className="whitespace-pre-line">Giá trị từ lời đọc: <strong>{display(alternative)}</strong></p>
      {alternative.evidence?.map((e, index) => (
        <Button key={index} variant="ghost" size="xs" className={`justify-self-start ${LISTEN_BUTTON}`}
          onClick={() => onPlay({ utteranceId: e.utterance_id, quote: e.quote })}>
          <Play /> Nghe lượt #{seqById[e.utterance_id]}
        </Button>
      ))}
      <div className="flex flex-wrap gap-1">
        <Button disabled={saving} size="xs" variant="outline" className="h-auto min-h-7 whitespace-normal text-foreground"
          onClick={() => resolve("keep_manual")}>Giữ giá trị nhập tay</Button>
        {alternative.status === "uncertain" ? (
          <span>Kiểm tra lời đọc và nhập trực tiếp vào ô để xác nhận.</span>
        ) : (
          <Button disabled={saving} size="xs" variant="outline" className="h-auto min-h-7 whitespace-normal text-foreground"
            onClick={() => resolve("use_dictation")}>Dùng giá trị từ lời đọc</Button>
        )}
      </div>
    </div>
  );
}
