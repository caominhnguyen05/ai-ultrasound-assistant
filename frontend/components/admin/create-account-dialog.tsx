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
import { createAccount } from "@/lib/api/admin";
import type { AccountCreated } from "@/lib/api/types";

import { useAction } from "./use-action";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Mounted only while open, so each opening starts empty. */
export function CreateAccountDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (result: AccountCreated) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const { busy, error, run } = useAction();
  const nameError = submitted && !name.trim() ? "Vui lòng nhập họ và tên." : undefined;
  const emailError = submitted && !EMAIL.test(email.trim()) ? "Vui lòng nhập email hợp lệ." : undefined;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || !EMAIL.test(email.trim())) return;
    void run(async () => onCreated(await createAccount({ name: name.trim(), email: email.trim() })));
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="pr-8">Tạo tài khoản bác sĩ</DialogTitle>
            <DialogDescription>Bác sĩ sẽ nhận email để tự đặt mật khẩu.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="account-name">Họ và tên</Label>
            <Input id="account-name" value={name} maxLength={100} autoComplete="off"
              aria-invalid={nameError ? true : undefined} onChange={(event) => setName(event.target.value)} />
            {nameError && <p className="text-sm text-destructive">{nameError}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="account-email">Email</Label>
            <Input id="account-email" type="email" value={email} maxLength={254} autoComplete="off"
              aria-invalid={emailError ? true : undefined} onChange={(event) => setEmail(event.target.value)} />
            {emailError && <p className="text-sm text-destructive">{emailError}</p>}
          </div>
          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" className={CANCEL_STYLE} />} disabled={busy}>Hủy</DialogClose>
            <PrimaryButton type="submit" disabled={busy}>{busy ? "Đang tạo…" : "Tạo tài khoản"}</PrimaryButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
