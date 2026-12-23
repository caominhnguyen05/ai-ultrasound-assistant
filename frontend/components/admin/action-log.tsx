"use client";

import { useEffect, useState } from "react";

import { HistoryPagination } from "@/components/history/history-pagination";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TableCell } from "@/components/ui/table";
import { listActions } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { AdminAction, AdminActionPage } from "@/lib/api/types";
import { formatExportTime } from "@/lib/session/finalize";

import { ADMIN_PAGE_SIZE, AdminTable, AdminTableRow, AdminTableSkeleton } from "./admin-table";

const ACTION_LABEL: Record<AdminAction["action"], string> = {
  create: "Tạo tài khoản",
  rename: "Sửa tên",
  resend_email: "Gửi lại email",
  lock: "Khóa",
  unlock: "Mở khóa",
};

const COLUMNS = ["Thời gian", "Quản trị viên", "Thao tác", "Tài khoản", "Email"];

export function ActionLog() {
  // A new object each time, so "Thử lại" loads the same page again.
  const [query, setQuery] = useState({ page: 1 });
  const [data, setData] = useState<AdminActionPage>();
  const [failure, setFailure] = useState<{ query: object; message: string }>();

  useEffect(() => {
    const controller = new AbortController();
    listActions({ ...query, limit: ADMIN_PAGE_SIZE }, controller.signal).then((page) => {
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
  if (!data) return <AdminTableSkeleton label="Đang tải nhật ký" columns={COLUMNS} />;
  if (data.items.length === 0) {
    return <p role="status" className="py-4 text-sm text-muted-foreground">Chưa có thao tác nào.</p>;
  }
  return (
    <div className="grid min-w-0 gap-3">
      <AdminTable label="Nhật ký quản trị" columns={COLUMNS}>
        {data.items.map((item) => (
          <AdminTableRow key={item.id}>
            <TableCell>{formatExportTime(item.created_at)}</TableCell>
            <TableCell className="max-w-64 truncate" title={item.actor_name ?? undefined}>{item.actor_name ?? "Quản trị viên cục bộ"}</TableCell>
            <TableCell>{ACTION_LABEL[item.action]}</TableCell>
            <TableCell className="max-w-80 truncate font-semibold" title={item.account_name}>{item.account_name}</TableCell>
            <TableCell className="max-w-80 truncate" title={item.account_email}>{item.account_email}</TableCell>
          </AdminTableRow>
        ))}
      </AdminTable>
      <HistoryPagination page={query.page} pages={Math.max(1, Math.ceil(data.total / data.limit))}
        total={data.total} limit={data.limit} noun="thao tác" label="Phân trang nhật ký"
        onPage={(page) => setQuery({ page })} />
    </div>
  );
}
