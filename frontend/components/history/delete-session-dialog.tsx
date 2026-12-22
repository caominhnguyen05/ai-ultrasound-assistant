"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, CANCEL_STYLE } from "@/components/ui/button";
import { ApiError, deleteSession } from "@/lib/api/client";
import type { SessionSummary } from "@/lib/api/types";

export function DeleteSessionDialog({ session, onDeleted, disabled }: {
  session: SessionSummary;
  onDeleted: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await deleteSession(session.id);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        setError(error instanceof ApiError ? error.message_vi : "Không xoá được phiên. Vui lòng thử lại.");
        inFlight.current = false;
        setBusy(false);
        return;
      }
    }
    setOpen(false);
    onDeleted();
    inFlight.current = false;
    setBusy(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => {
      if (inFlight.current) return;
      setError(undefined);
      setOpen(next);
    }}>
      <AlertDialogTrigger
        render={<Button variant="ghost" size="icon-sm" className="text-panel-muted" />}
        disabled={disabled}
        aria-label={`Xoá phiên ${session.patient_name}`}>
        <Trash2 aria-hidden />
      </AlertDialogTrigger>
      <AlertDialogContent closeDisabled={busy}>
        <AlertDialogHeader>
          <AlertDialogTitle className="pr-8">Xoá phiên này?</AlertDialogTitle>
          <AlertDialogDescription>
            Phiên của {session.patient_name} (mã {session.patient_code}) cùng toàn bộ bản ghi âm,
            transcript, báo cáo và các tệp DOCX đã xuất sẽ bị xoá vĩnh viễn. Không thể hoàn tác.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <Alert variant="destructive">{error}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel className={CANCEL_STYLE} disabled={busy}>Hủy</AlertDialogCancel>
          <Button variant="destructive" className="min-h-10 rounded-[6px] font-semibold" disabled={busy} onClick={() => void confirm()}>
            {busy ? "Đang xoá…" : "Xoá phiên"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
