import { Ellipsis } from "lucide-react";
import { useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FieldValue, ReportState } from "@/lib/api/types";
import type { FieldMeta } from "@/lib/session/labels";
import type { InputValue, ReportEdits } from "@/lib/session/use-report-edits";
import { emptyNewSession, validateNewSession } from "@/lib/validation/new-session";

// Server limit for one text value (backend MAX_TEXT).
const MAX_TEXT = 2000;

function onEnter(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
  if (event.key === "Enter" && !event.nativeEvent.isComposing && !event.shiftKey) {
    event.preventDefault();
    event.currentTarget.blur();
  }
}

function Feedback({ name, edits }: { name: string; edits: ReportEdits }) {
  const draft = edits.drafts[name];
  if (draft?.phase !== "failed") return null;
  return (
    <div role="alert" className="text-left text-xs font-normal text-destructive">
      {draft.message}
      {draft.change && <Button variant="link" size="sm" onClick={() => edits.retry(name)}>Thử lại</Button>}
      <Button variant="link" size="sm" onClick={() => edits.discard(name)}>Bỏ sửa</Button>
    </div>
  );
}

function Choice({ options, label, value, select }: {
  options: FieldMeta["options"]; label: string; value: string; select: (code: string) => void;
}) {
  return (
    <Select value={value || null} onValueChange={(code) => select(code ?? "")}>
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue placeholder="Chọn…">{options.find((o) => o.code === value)?.label_vi}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="ring-foreground/20">
        <SelectGroup>
          <SelectItem value="">Để trống</SelectItem>
          {options.map((o) => <SelectItem key={o.code} value={o.code}>{o.label_vi}</SelectItem>)}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function PlainEditor({ name, label, stored, edits, op }: {
  name: string; label: string; stored?: string | null; edits: ReportEdits; op: "note" | "patient";
}) {
  const draft = edits.drafts[name];
  const raw = String(draft?.value ?? stored ?? "");
  function save(value: string) {
    if (name === "patient_name" || name === "patient_code") {
      const error = validateNewSession({ ...emptyNewSession, [name]: value })[name];
      if (error) return edits.invalid(name, error);
    }
    edits.commit({ op, field: name, value: value.trim() || null }, { value });
  }
  return (
    <div className="grid min-w-0 gap-1">
      {name === "sex" ? (
        <Choice options={["Nam", "Nữ"].map((code) => ({ code, label_vi: code }))}
          label={label} value={raw} select={save} />
      ) : (
        <Input value={raw} maxLength={MAX_TEXT} aria-label={label} aria-invalid={draft?.phase === "failed"}
          placeholder={op === "note" ? "Ghi chú" : "—"}
          onChange={(e) => edits.edit(name, { value: e.target.value })}
          onKeyDown={onEnter} onBlur={() => { if (draft?.phase === "editing") save(raw); }} />
      )}
      <Feedback name={name} edits={edits} />
    </div>
  );
}

const patientLabels = {
  patient_name: "Họ và tên", patient_code: "Mã người bệnh", birth_date: "Ngày sinh",
  sex: "Giới tính", address: "Địa chỉ", phone: "Số điện thoại",
  indication: "Chẩn đoán/Chỉ định", referring_doctor: "Bác sĩ chỉ định",
};

export function PatientEditor({ patient, edits }: { patient: ReportState["section_i"]; edits: ReportEdits }) {
  return (
    <div className="grid min-w-0 gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
      {Object.entries(patientLabels).map(([name, label]) => (
        <div key={name} className="grid min-w-0 gap-1">
          <span className="text-muted-foreground">{label}</span>
          <PlainEditor op="patient" name={name} label={label} edits={edits}
            stored={patient[name as keyof typeof patient]} />
        </div>
      ))}
    </div>
  );
}

type Props = { meta: FieldMeta; field: FieldValue; edits: ReportEdits };

export function inputFor(meta: FieldMeta, field: FieldValue): InputValue {
  const value = field.value;
  if (meta.type === "set") return { value: Array.isArray(value) ? value : [], detail: field.detail ?? "" };
  return { value: Array.isArray(value) ? value.join("\n") : String(value ?? ""), detail: field.detail ?? "" };
}

export function FieldEditor({ meta, field, edits }: Props) {
  const { key, label_vi: label, type } = meta;
  const draft = edits.drafts[key];
  const { value, detail } = draft ?? inputFor(meta, field);
  const numeric = type === "number";
  const uncertain = field.status === "uncertain";
  const missingUnit = field.warnings?.includes("unit_missing");
  function save(next: InputValue, confirmed = false) {
    let parsed: number | string | string[] = typeof next.value === "string" ? next.value.trim() : next.value;
    const text = next.detail?.trim() || null;
    if (!parsed.length) {
      if (text) {
        edits.edit(key, next);
        return edits.invalid(key, "Chọn giá trị hoặc xóa phần mô tả.");
      }
      return edits.commit({ op: "clear", field: key }, next);
    }
    if (numeric) {
      const number = String(parsed).replace(",", ".");
      if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(number) || !Number.isFinite(Number(number))) {
        return edits.invalid(key, "Nhập một số hợp lệ.");
      }
      if (missingUnit && !confirmed) return edits.invalid(key, "Vui lòng xác nhận đơn vị.");
      parsed = Number(number);
    } else if (type === "list") {
      parsed = String(parsed).split("\n").map((s) => s.trim()).filter(Boolean);
    }
    edits.commit({ op: "set", field: key, value: parsed, unit: meta.unit, detail: text }, next);
  }

  const blur = () => { if (draft?.phase === "editing") save({ value, detail }); };
  const control = {
    "aria-label": label, "aria-invalid": draft?.phase === "failed",
    value: String(value), onKeyDown: onEnter, onBlur: blur,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      edits.edit(key, { value: e.target.value, detail }),
  };
  return (
    <div className="grid min-w-0 gap-1.5">
      {numeric ? (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
          <Input {...control} inputMode="decimal" placeholder="—" className="min-w-12 flex-1 px-1.5 text-right tabular-nums" />
          <span className="text-xs font-normal text-muted-foreground">{missingUnit ? "?" : meta.unit}</span>
        </div>
      ) : type === "enum" ? (
        <Choice label={label} value={String(value)} options={meta.options}
          select={(code) => save({ value: code, detail })} />
      ) : type === "set" ? (
        <div role="group" aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1">
          {meta.options.map(({ code, label_vi }) => {
            const codes = Array.isArray(value) ? value : [];
            return (
              <label key={code} className="flex min-h-8 items-center gap-2 text-sm">
                <Checkbox checked={codes.includes(code)} onCheckedChange={(checked) =>
                  save({ value: checked ? [...codes, code] : codes.filter((v) => v !== code), detail })} />
                {label_vi}
              </label>
            );
          })}
        </div>
      ) : (
        <Textarea {...control} maxLength={type === "list" ? undefined : MAX_TEXT} placeholder={type === "list" ? "Mỗi kết luận một dòng · Shift + Enter để xuống dòng" : "—"} />
      )}
      {meta.detail_label && (
        <Input aria-label={label + " · " + meta.detail_label} placeholder={meta.detail_label} maxLength={MAX_TEXT}
          value={detail ?? ""} onKeyDown={onEnter} onBlur={blur}
          onChange={(e) => edits.edit(key, { value, detail: e.target.value })} />
      )}
      {(uncertain || missingUnit) && (
        <Button size="xs" variant="outline" className="h-auto min-h-7 whitespace-normal"
          disabled={draft?.phase === "saving"} onClick={() => save({ value, detail }, true)}>
          {missingUnit ? "Xác nhận " + meta.unit : "Xác nhận"}
        </Button>
      )}
      <Feedback name={key} edits={edits} />
    </div>
  );
}

export function FieldActions({ meta, edits, note }: Omit<Props, "field"> & { note?: string }) {
  const [open, setOpen] = useState(false);
  const key = meta.key;
  const noteKey = key + "_note";
  function choose(op: "clear" | "not_assessed") {
    edits.commit({ op, field: key }, { value: meta.type === "set" ? [] : "" });
    setOpen(false);
  }
  return (
    <>
      <Button size="icon-xs" variant="ghost" aria-expanded={open}
        aria-label={"Tùy chọn " + meta.label_vi} onClick={() => setOpen(!open)}><Ellipsis /></Button>
      {open && (
        <div className="flex w-full flex-wrap gap-1">
          <Button size="xs" variant="outline" onClick={() => choose("clear")}>Xóa giá trị</Button>
          {meta.type !== "list" && <Button size="xs" className="h-auto min-h-6 whitespace-normal"
            variant="outline" onClick={() => choose("not_assessed")}>Không đánh giá</Button>}
        </div>
      )}
      {meta.section === "III" && (open || note || edits.drafts[noteKey]) && (
        <div className="w-full">
          <PlainEditor name={noteKey} label={"Ghi chú " + meta.label_vi} op="note" stored={note} edits={edits} />
        </div>
      )}
    </>
  );
}
