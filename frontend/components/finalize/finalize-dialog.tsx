"use client";

import { FileDown, Loader2, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, CANCEL_STYLE } from "@/components/ui/button";
import { PrimaryButton } from "@/components/common/primary-button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/client";
import type { ExportOut, ReportOut } from "@/lib/api/types";
import { blankFields, warningLines } from "@/lib/session/finalize";
import { REPORT_SECTIONS } from "@/lib/session/labels";
import type { Blockers } from "@/lib/session/use-dictation-flow";

const ACK = "Tôi đã xem lại báo cáo và xác nhận các mục để trống";
const ACTION = "Hoàn tất & tải DOCX";

/** Highlights the row (report-panel ANCHOR) until focus leaves it and the inputs inside it. */
function markJumped(row: HTMLElement) {
  const clear = (event: FocusEvent) => {
    if (row.contains(event.relatedTarget as Node | null)) return;
    row.removeAttribute("data-jumped");
    row.removeEventListener("focusout", clear);
  };
  row.setAttribute("data-jumped", "");
  row.addEventListener("focusout", clear);
}

function blockerLines(blockers: Blockers): string[] {
  return [
    blockers.conflicts.length > 0 && `Còn ${blockers.conflicts.length} giá trị chờ xử lý xung đột`,
    blockers.stale && "Báo cáo chưa cập nhật lượt nói mới nhất",
    blockers.processing && "Còn lượt ghi âm đang tải lên hoặc đang nhận dạng",
    blockers.failed && "Còn lượt ghi âm bị lỗi: thử lại hoặc loại khỏi báo cáo",
    blockers.saving && "Đang lưu thay đổi",
    blockers.unsaved.length > 0 && `Còn ${blockers.unsaved.length} thay đổi chưa lưu`,
  ].filter((line): line is string => Boolean(line));
}

/** A field to go and look at, drawn as a chip so it reads as something to click. */
function FieldLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}
      className="h-auto min-h-8 rounded-full px-3 py-1 text-left text-[13px] font-normal whitespace-normal text-foreground hover:border-action hover:bg-action-soft hover:text-action">
      {label}
    </Button>
  );
}

export function FinalizeDialog({
  report, blockers, onFinalize, onDone,
}: {
  report: ReportOut;
  blockers: Blockers;
  onFinalize: (acknowledged: boolean) => Promise<ExportOut>;
  onDone: (exported: ExportOut) => void;
}) {
  const [open, setOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const jumpTarget = useRef<HTMLElement | null>(null);

  const reasons = blockerLines(blockers);
  const warnings = warningLines(report);
  const blanks = blankFields(report);
  const sections = REPORT_SECTIONS.filter((s) => blanks.some((b) => b.section === s.id));
  const disabled = sending || reasons.length > 0 || (blanks.length > 0 && !acknowledged);

  function changeOpen(next: boolean) {
    if (next) {
      setAcknowledged(false);
      setError(undefined);
      jumpTarget.current = null;
    }
    setOpen(next);
  }

  function jump(key: string) {
    const target = document.getElementById(`field-${key}`);
    jumpTarget.current = target;
    target?.scrollIntoView?.({ block: "center" });
    if (target) markJumped(target);
    setOpen(false);
  }

  async function confirm() {
    if (inFlight.current || disabled) return;
    inFlight.current = true;
    setSending(true);
    setError(undefined);
    try {
      const exported = await onFinalize(blanks.length > 0 && acknowledged);
      setOpen(false);
      onDone(exported);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message_vi : "Không hoàn tất được báo cáo.");
      // A 409 refreshed the report: the blank list may differ from the one acknowledged.
      if (failure instanceof ApiError && failure.status === 409) setAcknowledged(false);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<PrimaryButton />}>
        <FileDown aria-hidden /> {ACTION}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl"
        finalFocus={() => jumpTarget.current ?? true}>
        <DialogHeader className="-mx-4 gap-1.5 border-b px-5 pr-14 pb-4">
          <DialogTitle className="text-lg font-semibold">Hoàn tất báo cáo</DialogTitle>
          <DialogDescription>Tệp DOCX được tạo từ phiên bản hiện tại của báo cáo.</DialogDescription>
        </DialogHeader>
        <div className="-mx-4 max-h-[52vh] overflow-y-auto px-5 [scrollbar-color:var(--panel-scrollbar)_transparent] [scrollbar-width:thin] empty:hidden">
          <div className="grid gap-5">
            {reasons.length > 0 && (
              <Alert variant="destructive">
                <TriangleAlert aria-hidden />
                <AlertTitle>Chưa thể hoàn tất</AlertTitle>
                <AlertDescription>
                  <ul className="grid gap-1">
                    {reasons.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                  {blockers.conflicts.length + blockers.unsaved.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {[...blockers.conflicts, ...blockers.unsaved].map((f, i) => (
                        <li key={`${i}-${f.key}`}><FieldLink label={f.label} onClick={() => jump(f.key)} /></li>
                      ))}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {warnings.length > 0 && (
              <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-50">
                <TriangleAlert aria-hidden />
                <AlertTitle>Cảnh báo (không chặn hoàn tất)</AlertTitle>
                <AlertDescription className="text-inherit">
                  <ul className="grid gap-1">
                    {warnings.map((w, i) => <li key={`${w.key}-${i}`}>{w.text}</li>)}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {blanks.length > 0 && (
              <section aria-labelledby="finalize-blanks" className="grid gap-3">
                <div className="grid gap-0.5">
                  <h3 id="finalize-blanks" className="text-[15px] font-semibold">
                    Các mục để trống ({blanks.length})
                  </h3>
                  <p className="text-[13px] text-muted-foreground">Chọn một mục để đến vị trí đó trong báo cáo.</p>
                </div>
                <div className="divide-y rounded-lg border">
                  {sections.map((s) => {
                    const items = blanks.filter((b) => b.section === s.id);
                    return (
                      <div key={s.id} role="group" aria-labelledby={`finalize-${s.id}`} className="grid gap-2.5 p-3">
                        <p id={`finalize-${s.id}`} className="flex items-center justify-between gap-3 text-[13px] font-semibold">
                          <span>{s.id}. {s.title}</span>{" "}
                          <span className="rounded-full bg-panel-card px-2 py-0.5 text-xs font-medium text-panel-muted tabular-nums">
                            {items.length}
                          </span>
                        </p>
                        <ul className="flex flex-wrap gap-2">
                          {items.map((b) => (
                            <li key={b.key}><FieldLink label={b.label} onClick={() => jump(b.key)} /></li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
        {/* Outside the scroll area so it stays visible with a long blank list. */}
        {blanks.length > 0 && (
          <div className="flex items-start gap-3 rounded-lg bg-panel-card p-3">
            <Checkbox id="finalize-ack" className="mt-px bg-background" checked={acknowledged}
              onCheckedChange={(checked) => setAcknowledged(checked === true)} />
            <Label htmlFor="finalize-ack" className="leading-snug">{ACK}</Label>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="sm:grid sm:grid-cols-2">
          <DialogClose render={<Button variant="outline" className={CANCEL_STYLE} />}>Hủy</DialogClose>
          <PrimaryButton disabled={disabled} onClick={confirm}>
            {sending ? <><Loader2 aria-hidden className="motion-safe:animate-spin" /> Đang tạo tệp…</>
              : <><FileDown aria-hidden /> {ACTION}</>}
          </PrimaryButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
