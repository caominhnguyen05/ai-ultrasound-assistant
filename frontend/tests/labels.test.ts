import { expect, it } from "vitest";

import fields from "@/lib/session/fields.json";
import {
  ASSESSMENT_FIELDS, CONCLUSION_FIELDS, FUNCTION_FIELDS, MEASUREMENT_FIELDS, TECHNICAL_FIELDS,
  fieldLabel, formatFieldValue, fieldMeta, optionLabel,
} from "@/lib/session/labels";

it("every field in fields.json is in exactly one section group", () => {
  const groups = [TECHNICAL_FIELDS, MEASUREMENT_FIELDS, FUNCTION_FIELDS, ASSESSMENT_FIELDS, CONCLUSION_FIELDS];
  const keys = groups.flatMap((g) => g.map((f) => f.key));
  expect([...keys].sort()).toEqual(fields.map((f) => f.key).sort());
  expect(new Set(keys).size).toBe(keys.length);
});

it("Van ba lá / van ĐMP is one row", () => {
  expect(ASSESSMENT_FIELDS.map((f) => f.label)).toContain("Van ba lá / van ĐMP");
  expect(fieldMeta("tricuspid_valve")).toBeUndefined();
  expect(fieldLabel("tricuspid_pulmonary_valve")).toBe("Van ba lá / van ĐMP");
});

it("optionLabel maps codes to template labels", () => {
  expect(optionLabel("mitral_valve", "regurgitation")).toBe("Hở");
  expect(optionLabel("image_quality", "fair")).toBe("Trung bình");
  expect(optionLabel("image_quality", "unknown")).toBe("unknown");
});

it("formats each field type", () => {
  const base = { status: "recorded" as const, evidence: [], warnings: [] };
  expect(formatFieldValue({ ...base, value: null }, fieldMeta("lvef")!)).toBe("—");
  expect(formatFieldValue({ ...base, value: 48, unit: "mm" }, fieldMeta("lvidd")!)).toBe("48 mm");
  expect(formatFieldValue({ ...base, value: "fair" }, fieldMeta("image_quality")!)).toBe("Trung bình");
  expect(
    formatFieldValue({ ...base, value: ["regurgitation", "stenosis"], detail: "nhẹ" }, fieldMeta("mitral_valve")!),
  ).toBe("Hở, Hẹp — nhẹ");
  expect(formatFieldValue({ ...base, value: ["A", "B"] }, fieldMeta("conclusions")!)).toBe("1. A\n2. B");
});
