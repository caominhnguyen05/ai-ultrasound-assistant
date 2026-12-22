"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/common/primary-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError, createSession } from "@/lib/api/client";
import { formatDate, todayVnIso } from "@/lib/format";
import {
  emptyNewSession,
  validateNewSession,
  type NewSessionValues,
} from "@/lib/validation/new-session";

type TextKey = Exclude<keyof NewSessionValues, "sex" | "synthetic_confirmed">;

const TEXT_FIELDS: { key: TextKey; label: string }[] = [
  { key: "patient_name", label: "Họ và tên *" },
  { key: "patient_code", label: "Mã người bệnh *" },
  { key: "birth_date", label: "Ngày sinh" },
  { key: "address", label: "Địa chỉ" },
  { key: "phone", label: "Số điện thoại" },
  { key: "indication", label: "Chẩn đoán/chỉ định" },
  { key: "referring_doctor", label: "Bác sĩ chỉ định" },
];

const subscribeNever = () => () => {};

export function NewSessionForm() {
  // Read the clock only in the browser (the server snapshot is empty) so prerender stays static.
  const examDate = useSyncExternalStore(
    subscribeNever,
    () => formatDate(todayVnIso()),
    () => "",
  );
  const router = useRouter();
  const [values, setValues] = useState<NewSessionValues>(emptyNewSession);
  const [errors, setErrors] = useState<Partial<Record<keyof NewSessionValues, string>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A shown error goes away once its field is valid; new errors wait for the next submit.
  function change(next: NewSessionValues) {
    setValues(next);
    const still = validateNewSession(next);
    setErrors((shown) =>
      Object.fromEntries(Object.entries(shown).filter(([key]) => key in still)),
    );
  }

  // Cleared before leaving: Next keeps this page's state for the next visit.
  function onCancel() {
    setValues(emptyNewSession);
    setErrors({});
    setApiError(null);
    router.push("/sessions");
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const found = validateNewSession(values);
    setErrors(found);
    setApiError(null);
    if (Object.keys(found).length > 0) return;
    setSubmitting(true);
    try {
      const { sex, ...rest } = values;
      const created = await createSession({
        ...rest,
        sex: sex === "" ? null : sex,
      });
      // Next keeps this page's state after navigating away, so leave it ready for the next session.
      setValues(emptyNewSession);
      setSubmitting(false);
      router.push(`/sessions/${created.id}`);
    } catch (error) {
      setApiError(
        error instanceof ApiError ? error.message_vi : "Không tạo được phiên. Vui lòng thử lại.",
      );
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Phiên mới</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4 md:grid-cols-2">
          {TEXT_FIELDS.map(({ key, label }) => (
            <div key={key} className="grid gap-1.5">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key}
                value={values[key]}
                aria-invalid={errors[key] ? true : undefined}
                onChange={(e) => change({ ...values, [key]: e.target.value })}
              />
              {errors[key] && <p className="text-sm text-destructive">{errors[key]}</p>}
            </div>
          ))}
          <div className="grid gap-1.5">
            <Label htmlFor="sex">Giới tính</Label>
            <Select
              value={values.sex === "" ? null : values.sex}
              onValueChange={(v) => change({ ...values, sex: (v ?? "") as NewSessionValues["sex"] })}
            >
              <SelectTrigger id="sex" className="w-full">
                <SelectValue placeholder="Chọn giới tính" />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="ring-foreground/20">
                <SelectGroup>
                  <SelectItem value="Nam">Nam</SelectItem>
                  <SelectItem value="Nữ">Nữ</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Ngày thực hiện</span>
            <p className="text-sm text-muted-foreground">{examDate}</p>
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="synthetic_confirmed"
                checked={values.synthetic_confirmed}
                onCheckedChange={(checked) =>
                  change({ ...values, synthetic_confirmed: checked === true })
                }
              />
              <Label htmlFor="synthetic_confirmed">
                Tôi xác nhận chỉ sử dụng dữ liệu giả lập
              </Label>
            </div>
            {errors.synthetic_confirmed && (
              <p className="text-sm text-destructive">{errors.synthetic_confirmed}</p>
            )}
          </div>
          {apiError && (
            <Alert variant="destructive" className="md:col-span-2">
              <AlertDescription>{apiError}</AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-3 md:col-span-2">
            <Button type="button" variant="outline" className="h-10 rounded-[6px] text-sm font-semibold"
              disabled={submitting} onClick={onCancel}>
              Hủy/Quay lại
            </Button>
            <PrimaryButton type="submit" disabled={submitting}>
              Tạo phiên
            </PrimaryButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
