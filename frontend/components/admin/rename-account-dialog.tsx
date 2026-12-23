"use client";

import { useState, type FormEvent } from "react";

import { PrimaryButton } from "@/components/common/primary-button";
import { Alert } from "@/components/ui/alert";
import { Button, CANCEL_STYLE } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { renameAccount } from "@/lib/api/admin";
import type { Account } from "@/lib/api/types";

import { useAction } from "./use-action";

export function RenameAccountDialog({ account, onClose, onRenamed }: {
  account: Account;
  onClose: () => void;
  onRenamed: (name: string) => void;
}) {
  const [name, setName] = useState(account.name);
  const { busy, error, run } = useAction();
  const next = name.trim();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!next) return;
    void run(async () => {
      await renameAccount(account.id, next);
      onRenamed(next);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="pr-8">Sửa tên</DialogTitle>
            <DialogDescription>
              Tên mới hiện trên màn hình của bác sĩ từ lần đăng nhập sau.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="account-rename">Họ và tên</Label>
            <Input id="account-rename" value={name} maxLength={100} autoComplete="off"
              aria-invalid={next ? undefined : true} onChange={(event) => setName(event.target.value)} />
            {!next && <p className="text-sm text-destructive">Vui lòng nhập họ và tên.</p>}
          </div>
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" className={CANCEL_STYLE} />} disabled={busy}>Hủy</DialogClose>
            <PrimaryButton type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</PrimaryButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
