import type { RejectReason } from "@/lib/api/types";

/** Display order and Vietnamese labels (docs/GLOSSARY.md). Never rely on object key order. */
export const FIELD_LABELS: { key: string; label: string }[] = [
  { key: "lvidd", label: "Đường kính thất trái cuối tâm trương" },
  { key: "lvids", label: "Đường kính thất trái cuối tâm thu" },
  { key: "lvef", label: "Phân suất tống máu thất trái" },
];

export const STATUS_CHIP_VI = {
  unrecorded: "Chưa ghi nhận",
  recorded: "Đã ghi nhận",
} as const;

export const WARNING_CHIP_VI = "Cần kiểm tra";

export const REJECT_REASON_VI: Record<RejectReason, string> = {
  quote_not_found: "Trích dẫn không có trong lời nói",
  value_mismatch: "Giá trị không khớp với trích dẫn",
  binding: "Giá trị không gắn đúng chỉ số",
  unit_missing: "Thiếu đơn vị",
  unit_mismatch: "Sai đơn vị",
  schema: "Dữ liệu không hợp lệ",
};

export function fieldLabel(key: string): string {
  return FIELD_LABELS.find((f) => f.key === key)?.label ?? key;
}
