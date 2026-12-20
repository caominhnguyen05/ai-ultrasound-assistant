import type { RejectReason } from "@/lib/api/types";

export const REPORT_SECTIONS = [
  { id: "I", short: "Người bệnh", title: "Thông tin người bệnh" },
  { id: "II", short: "Kỹ thuật", title: "Thông tin kỹ thuật" },
  { id: "III", short: "Thông số", title: "Các thông số siêu âm tim" },
  { id: "IV", short: "Đánh giá", title: "Đánh giá cấu trúc và chức năng tim" },
  { id: "V", short: "Kết luận", title: "Kết luận" },
  { id: "VI", short: "Xác nhận", title: "Xác nhận" },
];

/** Display order and Vietnamese labels from docs/GLOSSARY.md. */
export const TECHNICAL_FIELDS = [
  { key: "method", label: "Phương pháp" },
  { key: "modalities", label: "Kiểu khảo sát" },
  { key: "image_quality", label: "Chất lượng hình ảnh" },
  { key: "heart_rate", label: "Nhịp tim" },
];

export const MEASUREMENT_FIELDS = [
  { key: "lvidd", label: "Đường kính thất trái cuối tâm trương", short: "LVIDd" },
  { key: "lvids", label: "Đường kính thất trái cuối tâm thu", short: "LVIDs" },
  { key: "lvef", label: "Phân suất tống máu thất trái", short: "LVEF" },
  { key: "fs", label: "Phân suất co ngắn sợi cơ", short: "FS" },
  { key: "la", label: "Đường kính nhĩ trái", short: "LA" },
  { key: "ao", label: "Đường kính gốc động mạch chủ", short: "Ao" },
  { key: "rv", label: "Đường kính thất phải", short: "RV" },
  { key: "av_peak_velocity", label: "Vận tốc tối đa qua van động mạch chủ" },
  { key: "pasp", label: "Áp lực động mạch phổi ước tính", short: "PASP" },
];

export const FUNCTION_FIELDS = [
  { key: "lv_regional_function", label: "Vận động vùng / chức năng thất trái" },
  { key: "lv_diastolic_function", label: "Chức năng tâm trương thất trái" },
];

export const ASSESSMENT_FIELDS = [
  { key: "chambers", label: "Buồng tim" },
  { key: "lv_contractility", label: "Chức năng co bóp thất trái" },
  { key: "mitral_valve", label: "Van hai lá" },
  { key: "aortic_valve", label: "Van động mạch chủ" },
  { key: "tricuspid_valve", label: "Van ba lá" },
  { key: "pulmonary_valve", label: "Van ĐMP" },
  { key: "pericardium_other", label: "Màng ngoài tim / khác" },
];

export const CONCLUSION_FIELDS = [
  { key: "conclusions", label: "Kết luận" },
  { key: "recommendations", label: "Đề nghị / khuyến nghị" },
];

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
  return [
    ...TECHNICAL_FIELDS, ...MEASUREMENT_FIELDS, ...FUNCTION_FIELDS,
    ...ASSESSMENT_FIELDS, ...CONCLUSION_FIELDS,
  ].find((f) => f.key === key)?.label ?? key;
}
