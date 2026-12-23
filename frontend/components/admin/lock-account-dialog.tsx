"use client";

import { Alert } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, CANCEL_STYLE } from "@/components/ui/button";
import { lockAccount } from "@/lib/api/admin";
import type { Account } from "@/lib/api/types";

import { useAction } from "./use-action";

export function LockAccountDialog({ account, onClose, onLocked }: {
  account: Account;
  onClose: () => void;
  onLocked: () => void;
}) {
  const { busy, error, run } = useAction();
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <AlertDialogContent closeDisabled={busy}>
        <AlertDialogHeader>
          <AlertDialogTitle className="pr-8">Khóa tài khoản này?</AlertDialogTitle>
          <AlertDialogDescription>
            {`${account.name} sẽ không dùng được ứng dụng ngay lập tức. Các phiên đã tạo vẫn được giữ lại.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <Alert variant="destructive">{error}</Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel className={CANCEL_STYLE} disabled={busy}>Hủy</AlertDialogCancel>
          <Button variant="destructive" className="min-h-10 rounded-[6px] font-semibold" disabled={busy}
            onClick={() => void run(async () => { await lockAccount(account.id); onLocked(); })}>
            {busy ? "Đang khóa…" : "Khóa tài khoản"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
