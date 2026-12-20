import type { FieldValue, RejectReason } from "@/lib/api/types";

import fieldsJson from "./fields.json";

export const REPORT_SECTIONS = [
  { id: "I", short: "Người bệnh", title: "Thông tin người bệnh" },
  { id: "II", short: "Kỹ thuật", title: "Thông tin kỹ thuật" },
  { id: "III", short: "Thông số", title: "Các thông số siêu âm tim" },
  { id: "IV", short: "Đánh giá", title: "Đánh giá cấu trúc và chức năng tim" },
  { id: "V", short: "Kết luận", title: "Kết luận" },
  { id: "VI", short: "Xác nhận", title: "Xác nhận" },
];

export type FieldMeta = {
  key: string;
  label_vi: string;
  section: "II" | "III" | "IV" | "V";
  type: "number" | "enum" | "set" | "text" | "list";
  unit: string | null;
  short: string | null;
  options: { code: string; label_vi: string }[];
  detail_label: string | null;
};

/** Field order, labels and options exported from backend/config/fields.yaml (D72). */
export const FIELDS = fieldsJson as FieldMeta[];

type FieldEntry = { key: string; label: string; short?: string };
const entries = (pick: (f: FieldMeta) => boolean): FieldEntry[] =>
  FIELDS.filter(pick).map((f) => ({ key: f.key, label: f.label_vi, ...(f.short ? { short: f.short } : {}) }));

export const TECHNICAL_FIELDS = entries((f) => f.section === "II");
export const MEASUREMENT_FIELDS = entries((f) => f.section === "III" && f.type === "number");
export const FUNCTION_FIELDS = entries((f) => f.section === "III" && f.type !== "number");
export const ASSESSMENT_FIELDS = entries((f) => f.section === "IV");
export const CONCLUSION_FIELDS = entries((f) => f.section === "V");

export function fieldMeta(key: string): FieldMeta | undefined {
  return FIELDS.find((f) => f.key === key);
}

export function optionLabel(key: string, code: string): string {
  return fieldMeta(key)?.options.find((o) => o.code === code)?.label_vi ?? code;
}

type Displayable = Pick<FieldValue, "value" | "unit" | "detail">;

/** The field's value as shown on the form (Vietnamese option labels, verbatim text). */
export function formatFieldValue(field: Displayable, meta: FieldMeta | undefined): string {
  const { value } = field;
  if (value == null || (Array.isArray(value) && value.length === 0)) return "—";
  const withDetail = (text: string) => (field.detail ? `${text} — ${field.detail}` : text);
  if (meta?.type === "list" && Array.isArray(value)) {
    return value.map((item, i) => `${i + 1}. ${item}`).join("\n");
  }
  if (Array.isArray(value)) return withDetail(value.map((code) => optionLabel(meta?.key ?? "", code)).join(", "));
  if (meta?.type === "enum") return withDetail(optionLabel(meta.key, String(value)));
  return [value, field.unit].filter((part) => part != null).join(" ");
}

export const WARNING_VI: Record<string, string> = {
  range: "Ngoài khoảng thường gặp",
  fs_mismatch: "FS khác giá trị tính từ LVIDd/LVIDs",
  unit_missing: "Không nghe thấy đơn vị",
  binding_unverified: "Chưa chắc thuộc chỉ số này",
  earlier_value_differs: "Lượt trước có giá trị khác",
};

export const STATUS_CHIP_VI = {
  unrecorded: "Chưa ghi nhận",
  recorded: "Đã ghi nhận",
  uncertain: "Cần xác nhận",
  not_assessed: "Không đánh giá",
} as const;

export const WARNING_CHIP_VI = "Cần kiểm tra";

export const REJECT_REASON_VI: Record<RejectReason, string> = {
  quote_not_found: "Trích dẫn không có trong lời nói",
  value_mismatch: "Giá trị không khớp với trích dẫn",
  binding: "Giá trị không gắn đúng chỉ số",
  unit_missing: "Thiếu đơn vị",
  unit_mismatch: "Sai đơn vị",
  schema: "Dữ liệu không hợp lệ",
  option_invalid: "Lựa chọn không hợp lệ",
  text_not_in_quote: "Nội dung không có trong lời nói",
};

export function fieldLabel(key: string): string {
  return fieldMeta(key)?.label_vi ?? key;
}
