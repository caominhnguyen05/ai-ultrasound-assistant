import { expect, it } from "vitest";

import { emptyNewSession, validateNewSession } from "@/lib/validation/new-session";

const valid = { ...emptyNewSession, patient_name: "A", patient_code: "1", synthetic_confirmed: true };

it("accepts a valid form", () => {
  expect(validateNewSession(valid)).toEqual({});
});

it("requires name, code and confirmation", () => {
  expect(validateNewSession(emptyNewSession)).toEqual({
    patient_name: "Vui lòng nhập họ và tên.",
    patient_code: "Vui lòng nhập mã người bệnh.",
    synthetic_confirmed: "Cần xác nhận chỉ sử dụng dữ liệu giả lập.",
  });
});

it("treats whitespace-only name as empty", () => {
  expect(validateNewSession({ ...valid, patient_name: "   " })).toEqual({
    patient_name: "Vui lòng nhập họ và tên.",
  });
});
