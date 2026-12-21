import type { FieldValue, RejectedOut } from "@/lib/api/types";
import { fieldMeta, optionLabel } from "@/lib/session/labels";

/**
 * "Cần xem" holds rejections the doctor still has to look at; "Lịch sử" holds those already
 * replaced by a newer accepted value or a manual entry for the same field.
 */
export function splitRejected(
  rejected: RejectedOut[],
  fields: Record<string, FieldValue | undefined>,
  seqById: Record<string, number>,
): { review: RejectedOut[]; history: RejectedOut[] } {
  const review: RejectedOut[] = [];
  const history: RejectedOut[] = [];
  for (const item of rejected) {
    const field = fields[item.field];
    const seq = seqById[item.utterance_id];
    const superseded =
      field !== undefined &&
      fieldMeta(item.field)?.type !== "list" &&
      ((field.source === "manual" && field.reviewed_rejections?.includes(item.utterance_id)) ||
        (seq !== undefined &&
          (field.evidence ?? []).some((e) => (seqById[e.utterance_id] ?? -1) > seq)));
    (superseded ? history : review).push(item);
  }
  return { review, history };
}

export function formatRejectedValue(item: RejectedOut): string {
  const { value } = item;
  if (value == null) return "—";
  if (Array.isArray(value)) return value.map((code) => optionLabel(item.field, code)).join(", ");
  return String(value);
}
