"use client";

import { FileDown, Loader2, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/common/primary-button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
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

function FieldLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="link" size="sm" className="h-auto min-h-7 px-0 text-left whitespace-normal"
      onClick={onClick}>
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
      <DialogContent showCloseButton={false} className="sm:max-w-lg"
        finalFocus={() => jumpTarget.current ?? true}>
        <DialogHeader>
          <DialogTitle>Hoàn tất báo cáo</DialogTitle>
          <DialogDescription>Tệp DOCX được tạo từ phiên bản hiện tại của báo cáo.</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[50vh]">
          <div className="grid gap-4 pr-3">
            {reasons.length > 0 && (
              <Alert variant="destructive">
                <TriangleAlert aria-hidden />
                <AlertTitle>Chưa thể hoàn tất</AlertTitle>
                <AlertDescription>
                  <ul className="grid gap-1">
                    {reasons.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                  {blockers.conflicts.length + blockers.unsaved.length > 0 && (
                    <ul className="flex flex-wrap gap-x-3">
                      {[...blockers.conflicts, ...blockers.unsaved].map((f, i) => (
                        <li key={`${i}-${f.key}`}><FieldLink label={f.label} onClick={() => jump(f.key)} /></li>
                      ))}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {warnings.length > 0 && (
              <Alert>
                <AlertTitle>Cảnh báo (không chặn hoàn tất)</AlertTitle>
                <AlertDescription>
                  <ul className="grid gap-1">
                    {warnings.map((w, i) => <li key={`${w.key}-${i}`}>{w.text}</li>)}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {blanks.length > 0 && (
              <section aria-labelledby="finalize-blanks" className="grid gap-2">
                <h3 id="finalize-blanks" className="text-sm font-semibold">
                  Các mục để trống ({blanks.length})
                </h3>
                {sections.map((s) => (
                  <div key={s.id} className="grid gap-0.5">
                    <p className="text-xs text-muted-foreground">{s.id}. {s.title}</p>
                    <ul className="flex flex-wrap gap-x-3">
                      {blanks.filter((b) => b.section === s.id).map((b) => (
                        <li key={b.key}><FieldLink label={b.label} onClick={() => jump(b.key)} /></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          </div>
        </ScrollArea>
        {/* Outside the scroll area so it stays visible with a long blank list. */}
        {blanks.length > 0 && (
          <div className="flex items-start gap-2">
            <Checkbox id="finalize-ack" checked={acknowledged}
              onCheckedChange={(checked) => setAcknowledged(checked === true)} />
            <Label htmlFor="finalize-ack" className="leading-snug">{ACK}</Label>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="min-h-10" />}>Hủy</DialogClose>
          <PrimaryButton disabled={disabled} onClick={confirm}>
            {sending ? <><Loader2 aria-hidden className="motion-safe:animate-spin" /> Đang tạo tệp…</>
              : <><FileDown aria-hidden /> {ACTION}</>}
          </PrimaryButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
