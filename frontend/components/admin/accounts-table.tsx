"use client";

import { Ellipsis, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { PrimaryButton } from "@/components/common/primary-button";
import { HistoryPagination } from "@/components/history/history-pagination";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAccounts, resendPasswordEmail, unlockAccount } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { Account, AccountCreated, AccountPage } from "@/lib/api/types";
import { formatExportTime } from "@/lib/session/finalize";

import { CreateAccountDialog } from "./create-account-dialog";
import { LockAccountDialog } from "./lock-account-dialog";
import { RenameAccountDialog } from "./rename-account-dialog";
import { useAction } from "./use-action";

type Query = { q: string; page: number };
type Open = { kind: "create" } | { kind: "rename" | "lock"; account: Account };

const MENU_ITEM = "min-h-10 cursor-pointer rounded-lg px-3";
const RESEND_HINT = "hãy chọn “Gửi lại email đặt mật khẩu”.";

function createdMessage({ email_sent, already_in_auth0 }: AccountCreated): string {
  if (already_in_auth0) {
    return `Đã thêm tài khoản có sẵn trên Auth0. Mật khẩu cũ vẫn dùng được; nếu bác sĩ chưa có mật khẩu, ${RESEND_HINT}`;
  }
  return email_sent
    ? "Đã tạo tài khoản và gửi email đặt mật khẩu."
    : "Đã tạo tài khoản nhưng chưa gửi được email. Hãy chọn “Gửi lại email đặt mật khẩu”.";
}

function AccountStatus({ status }: { status: Account["status"] }) {
  const locked = status === "locked";
  return (
    <Badge variant={locked ? "outline" : "secondary"} data-status={status}
      className={`h-auto rounded-[14px] px-3 py-1 text-[13.5px] ${
        locked ? "border-transparent bg-[#ffe9bf] text-[#5b3c00]" : "bg-[#e9eefc] text-foreground"}`}>
      {locked ? "Đã khóa" : "Hoạt động"}
    </Badge>
  );
}

function AccountsTableHead() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        {["Bác sĩ", "Email", "Trạng thái", "Đăng nhập cuối", "Số phiên"].map((label) => (
          <TableHead key={label} className="h-11 text-[13.5px] text-panel-muted">{label}</TableHead>
        ))}
        <TableHead><span className="sr-only">Thao tác</span></TableHead>
      </TableRow>
    </TableHeader>
  );
}

function AccountsSkeleton() {
  return (
    <div role="status" aria-label="Đang tải danh sách tài khoản">
      <Table className="min-w-max">
        <AccountsTableHead />
        <TableBody>
          {[0, 1, 2, 3].map((row) => (
            <TableRow key={row} className="h-[66px] hover:bg-transparent">
              <TableCell><Skeleton className="h-5 w-40" /></TableCell>
              <TableCell><Skeleton className="h-4 w-48" /></TableCell>
              <TableCell><Skeleton className="h-6 w-20 rounded-full" /></TableCell>
              <TableCell><Skeleton className="h-4 w-32" /></TableCell>
              <TableCell><Skeleton className="h-4 w-6" /></TableCell>
              <TableCell />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function AccountsTable() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState<Query>({ q: "", page: 1 });
  const [result, setResult] = useState<{ query: Query; data: AccountPage }>();
  const [failure, setFailure] = useState<{ query: Query; message: string }>();
  const [open, setOpen] = useState<Open>();
  const [notice, setNotice] = useState<string>();
  const action = useAction();

  useEffect(() => {
    const q = input.trim();
    const timer = setTimeout(() => {
      setQuery((current) => current.q === q ? current : { q, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    listAccounts(query, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ query, data });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setFailure({
        query,
        message: error instanceof ApiError ? error.message_vi : "Không tải được danh sách tài khoản. Vui lòng thử lại.",
      });
    });
    return () => controller.abort();
  }, [query]);

  // While the same search reloads (paging, or after an action) the rows on screen stay.
  const data = result?.query.q === query.q ? result.data : undefined;
  const loading = result?.query !== query;
  const error = failure?.query === query ? failure.message : undefined;
  const reload = () => setQuery((current) => ({ ...current }));

  function done(message: string) {
    setOpen(undefined);
    setNotice(message);
    reload();
  }

  function runRowAction(call: () => Promise<unknown>, message: string) {
    setNotice(undefined);
    void action.run(async () => {
      await call();
      done(message);
    });
  }

  return (
    <section className="grid min-w-0 gap-4" aria-label="Danh sách tài khoản">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full min-w-0 sm:w-[340px]">
          <Search aria-hidden className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-panel-muted" />
          <Input aria-label="Tìm tài khoản" placeholder="Tìm theo tên hoặc email"
            value={input} onChange={(event) => setInput(event.target.value)}
            className="h-10 rounded-[6px] border-[#cfd8dd] bg-white pl-9" />
        </div>
        <PrimaryButton onClick={() => setOpen({ kind: "create" })}>
          <Plus aria-hidden /> Tạo tài khoản
        </PrimaryButton>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {notice && <Alert role="status">{notice}</Alert>}
      </div>
      {action.error && <Alert variant="destructive">{action.error}</Alert>}
      <div aria-busy={loading && !error} className="grid min-w-0 gap-3">
        {error ? (
          <div className="grid justify-items-start gap-2">
            <Alert variant="destructive">{error}</Alert>
            <Button variant="outline" size="sm" onClick={reload}>Thử lại</Button>
          </div>
        ) : !data ? (
          <AccountsSkeleton />
        ) : data.items.length === 0 ? (
          <p role="status" className="py-4 text-sm text-muted-foreground">
            {query.q ? "Không tìm thấy tài khoản phù hợp." : "Chưa có tài khoản nào."}
          </p>
        ) : (
          <Table aria-label="Tài khoản" className="min-w-max">
            <AccountsTableHead />
            <TableBody>
              {data.items.map((account) => (
                <TableRow key={account.id} className="h-[66px] tabular-nums">
                  <TableCell className="max-w-80 truncate text-base font-semibold" title={account.name}>{account.name}</TableCell>
                  <TableCell className="max-w-80 truncate" title={account.email}>{account.email}</TableCell>
                  <TableCell><AccountStatus status={account.status} /></TableCell>
                  <TableCell>{account.last_login_at ? formatExportTime(account.last_login_at) : "Chưa đăng nhập"}</TableCell>
                  <TableCell>{account.session_count}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger disabled={action.busy}
                        render={<Button variant="ghost" size="icon-sm" className="text-panel-muted" aria-label={`Thao tác với ${account.name}`} />}>
                        <Ellipsis aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-64 rounded-xl p-2 shadow-lg">
                        <DropdownMenuItem className={MENU_ITEM} onClick={() => setOpen({ kind: "rename", account })}>
                          Sửa tên
                        </DropdownMenuItem>
                        <DropdownMenuItem className={MENU_ITEM}
                          onClick={() => runRowAction(() => resendPasswordEmail(account.id),
                            `Đã gửi email đặt mật khẩu cho ${account.email}.`)}>
                          Gửi lại email đặt mật khẩu
                        </DropdownMenuItem>
                        {account.status === "locked" ? (
                          <DropdownMenuItem className={MENU_ITEM}
                            onClick={() => runRowAction(() => unlockAccount(account.id), `Đã mở khóa tài khoản ${account.name}.`)}>
                            Mở khóa
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem className={MENU_ITEM} variant="destructive" disabled={account.is_self}
                            onClick={() => setOpen({ kind: "lock", account })}>
                            Khóa
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {data && !error && (
          <HistoryPagination page={query.page} pages={Math.max(1, Math.ceil(data.total / data.limit))}
            total={data.total} limit={data.limit} noun="tài khoản" label="Phân trang tài khoản"
            onPage={(page) => setQuery((current) => ({ ...current, page }))} />
        )}
      </div>
      {open?.kind === "create" && (
        <CreateAccountDialog onClose={() => setOpen(undefined)} onCreated={(created) => done(createdMessage(created))} />
      )}
      {open?.kind === "rename" && (
        <RenameAccountDialog account={open.account} onClose={() => setOpen(undefined)}
          onRenamed={(name) => done(`Đã đổi tên thành ${name}.`)} />
      )}
      {open?.kind === "lock" && (
        <LockAccountDialog account={open.account} onClose={() => setOpen(undefined)}
          onLocked={() => done(`Đã khóa tài khoản ${open.account.name}.`)} />
      )}
    </section>
  );
}
