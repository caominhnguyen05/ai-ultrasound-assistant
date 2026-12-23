"use client";

import { useEffect, useState } from "react";

import { HistoryPagination } from "@/components/history/history-pagination";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listActions } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { AdminAction, AdminActionPage } from "@/lib/api/types";
import { formatExportTime } from "@/lib/session/finalize";

const ACTION_LABEL: Record<AdminAction["action"], string> = {
  create: "Tạo tài khoản",
  rename: "Sửa tên",
  resend_email: "Gửi lại email",
  lock: "Khóa",
  unlock: "Mở khóa",
};

function ActionLogHead() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        {["Thời gian", "Quản trị viên", "Thao tác", "Tài khoản"].map((label) => (
          <TableHead key={label} className="h-11 text-[13.5px] text-panel-muted">{label}</TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

function ActionLogSkeleton() {
  return (
    <div role="status" aria-label="Đang tải nhật ký">
      <Table className="min-w-max">
        <ActionLogHead />
        <TableBody>
          {[0, 1, 2, 3].map((row) => (
            <TableRow key={row} className="h-[66px] hover:bg-transparent">
              <TableCell><Skeleton className="h-4 w-32" /></TableCell>
              <TableCell><Skeleton className="h-4 w-32" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24" /></TableCell>
              <TableCell>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="mt-1.5 h-3.5 w-48" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function ActionLog() {
  // A new object each time, so "Thử lại" loads the same page again.
  const [query, setQuery] = useState({ page: 1 });
  const [data, setData] = useState<AdminActionPage>();
  const [failure, setFailure] = useState<{ query: object; message: string }>();

  useEffect(() => {
    const controller = new AbortController();
    listActions(query, controller.signal).then((page) => {
      if (!controller.signal.aborted) setData(page);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setFailure({
        query,
        message: error instanceof ApiError ? error.message_vi : "Không tải được nhật ký. Vui lòng thử lại.",
      });
    });
    return () => controller.abort();
  }, [query]);

  if (failure?.query === query) {
    return (
      <div className="grid justify-items-start gap-2">
        <Alert variant="destructive">{failure.message}</Alert>
        <Button variant="outline" size="sm" onClick={() => setQuery({ ...query })}>Thử lại</Button>
      </div>
    );
  }
  if (!data) return <ActionLogSkeleton />;
  if (data.items.length === 0) {
    return <p role="status" className="py-4 text-sm text-muted-foreground">Chưa có thao tác nào.</p>;
  }
  return (
    <div className="grid min-w-0 gap-3">
      <Table aria-label="Nhật ký quản trị" className="min-w-max">
        <ActionLogHead />
        <TableBody>
          {data.items.map((item) => (
            <TableRow key={item.id} className="h-[66px] tabular-nums">
              <TableCell>{formatExportTime(item.created_at)}</TableCell>
              <TableCell className="max-w-64 truncate">{item.actor_name ?? "Quản trị viên cục bộ"}</TableCell>
              <TableCell>{ACTION_LABEL[item.action]}</TableCell>
              <TableCell className="max-w-80">
                <span className="block truncate text-base font-semibold">{item.account_name}</span>
                <span className="block truncate text-[13px] text-panel-muted">{item.account_email}</span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <HistoryPagination page={query.page} pages={Math.max(1, Math.ceil(data.total / data.limit))}
        total={data.total} limit={data.limit} noun="thao tác" label="Phân trang nhật ký"
        onPage={(page) => setQuery({ page })} />
    </div>
  );
}
