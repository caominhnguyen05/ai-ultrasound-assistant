export type NewSessionValues = {
  patient_name: string;
  patient_code: string;
  birth_date: string;
  sex: "" | "Nam" | "Nữ";
  address: string;
  phone: string;
  indication: string;
  referring_doctor: string;
  synthetic_confirmed: boolean;
};

export const emptyNewSession: NewSessionValues = {
  patient_name: "",
  patient_code: "",
  birth_date: "",
  sex: "",
  address: "",
  phone: "",
  indication: "",
  referring_doctor: "",
  synthetic_confirmed: false,
};

export function validateNewSession(
  v: NewSessionValues,
): Partial<Record<keyof NewSessionValues, string>> {
  const errors: Partial<Record<keyof NewSessionValues, string>> = {};
  if (v.patient_name.trim() === "") errors.patient_name = "Vui lòng nhập họ và tên.";
  if (v.patient_code.trim() === "") errors.patient_code = "Vui lòng nhập mã người bệnh.";
  if (!v.synthetic_confirmed) {
    errors.synthetic_confirmed = "Cần xác nhận chỉ sử dụng dữ liệu giả lập.";
  }
  return errors;
}
