import { expect, it } from "vitest";

import type { FieldValue, ReportOut } from "@/lib/api/types";
import {
  blankFields, conflictFields, formatExportTime, sessionStatus, warningLines,
} from "@/lib/session/finalize";
import { FIELDS } from "@/lib/session/labels";

function report(fields: Record<string, FieldValue>, version = 3, exported?: number | null): ReportOut {
  return {
    version,
    exported_version: exported ?? null,
    utterance_basis: [],
    state: {
      section_i: { patient_name: "A", patient_code: "B" },
      exam_date: "2026-12-21",
      fields,
    },
  } as ReportOut;
}

it("derives the session status from the exported version", () => {
  expect(sessionStatus(report({}, 3, null))).toBe("Nháp");
  expect(sessionStatus(report({}, 3, 3))).toBe("Đã xuất");
  expect(sessionStatus(report({}, 4, 3))).toBe("Đã sửa sau khi xuất");
});

it("lists unrecorded and missing fields in form order", () => {
  const blanks = blankFields(report({
    lvef: { status: "recorded", value: 60 },
    lvidd: { status: "not_assessed" },
    lvids: { status: "unrecorded" },
  }));
  const keys = blanks.map((b) => b.key);
  expect(keys).not.toContain("lvef");
  expect(keys).not.toContain("lvidd");
  expect(keys).toContain("lvids");
  expect(keys).toEqual(FIELDS.map((f) => f.key).filter((k) => k !== "lvef" && k !== "lvidd"));
  expect(blanks.find((b) => b.key === "lvids")).toMatchObject({
    label: "Đường kính thất trái cuối tâm thu", section: "III",
  });
});

it("lists known warnings and uncertain values, not unknown codes", () => {
  const lines = warningLines(report({
    lvef: { status: "recorded", value: 150, warnings: ["range", "mystery"] },
    la: { status: "uncertain", value: 40 },
  }));
  expect(lines).toEqual([
    { key: "lvef", text: "Phân suất tống máu thất trái: Ngoài khoảng thường gặp" },
    { key: "la", text: "Đường kính nhĩ trái: Cần xác nhận" },
  ]);
});

it("flags a value whose newer dictation was rejected (D64)", () => {
  expect(warningLines(report({
    lvef: { status: "recorded", value: 60, warnings: ["newer_value_rejected"] },
  }))).toEqual([
    { key: "lvef", text: "Phân suất tống máu thất trái: Cần kiểm tra – có lượt nói mới hơn bị loại" },
  ]);
});

it("lists fields with an unresolved conflict", () => {
  expect(conflictFields(report({
    lvef: { status: "recorded", value: 60, conflict: [{ value: 55, status: "recorded" }] },
    la: { status: "recorded", value: 40, conflict: [] },
  }))).toEqual([{ key: "lvef", label: "Phân suất tống máu thất trái" }]);
});

it("formats an export time in Vietnam time", () => {
  expect(formatExportTime("2026-12-21T17:05:00Z")).toBe("22/12/2026 00:05");
});
