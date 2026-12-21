import type { FieldValue, ReportOut } from "@/lib/api/types";

import { FIELDS, STATUS_CHIP_VI, WARNING_CHIP_VI, WARNING_VI } from "./labels";

export type SessionStatus = "Nháp" | "Đã xuất" | "Đã sửa sau khi xuất";

/** SPEC §4: derived from the report version and the version of the latest export. */
export function sessionStatus(report: Pick<ReportOut, "version" | "exported_version">): SessionStatus {
  if (report.exported_version == null) return "Nháp";
  return report.exported_version === report.version ? "Đã xuất" : "Đã sửa sau khi xuất";
}

function field(report: ReportOut, key: string): FieldValue {
  return report.state.fields[key] ?? { status: "unrecorded" };
}

export type FieldRef = { key: string; label: string };

/** Fields that would print as blanks, in form order. */
export function blankFields(report: ReportOut): (FieldRef & { section: string })[] {
  return FIELDS.filter((f) => (field(report, f.key).status ?? "unrecorded") === "unrecorded")
    .map((f) => ({ key: f.key, label: f.label_vi, section: f.section }));
}

/** D64: a later dictated value was rejected, so the kept value needs a look. */
const NEWER_REJECTED = `${WARNING_CHIP_VI} – có lượt nói mới hơn bị loại`;

/** Non-blocking warnings (SPEC F10, D64) and values still marked uncertain, in form order. */
export function warningLines(report: ReportOut): { key: string; text: string }[] {
  return FIELDS.flatMap((f) => {
    const value = field(report, f.key);
    const texts = (value.warnings ?? []).flatMap((w) => (WARNING_VI[w] ? [WARNING_VI[w]] : []));
    if (value.warnings?.includes("newer_value_rejected")) texts.push(NEWER_REJECTED);
    if (value.status === "uncertain") texts.push(STATUS_CHIP_VI.uncertain);
    return texts.map((text) => ({ key: f.key, text: `${f.label_vi}: ${text}` }));
  });
}

export function conflictFields(report: ReportOut): FieldRef[] {
  return FIELDS.filter((f) => field(report, f.key).conflict?.length)
    .map((f) => ({ key: f.key, label: f.label_vi }));
}

/** "2026-12-21T17:05:00Z" -> "22/12/2026 00:05" (UTC+7). */
export function formatExportTime(iso: string): string {
  const vn = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000).toISOString();
  return `${vn.slice(8, 10)}/${vn.slice(5, 7)}/${vn.slice(0, 4)} ${vn.slice(11, 16)}`;
}
