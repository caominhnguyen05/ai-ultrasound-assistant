"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { STATUS_LABEL, StatusBadge } from "@/components/session/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError, listSessions } from "@/lib/api/client";
import type { SessionPage } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { formatExportTime } from "@/lib/session/finalize";

import { DeleteSessionDialog } from "./delete-session-dialog";
import { HistoryPagination } from "./history-pagination";

type Query = { q: string; page: number };
type Result = { query: Query; data: SessionPage };
type Failure = { query: Query; message: string };

export function SessionHistory() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState<Query>({ q: "", page: 1 });
  const [result, setResult] = useState<Result>();
  const [failure, setFailure] = useState<Failure>();

  useEffect(() => {
    const q = input.trim();
    const timer = setTimeout(() => {
      setQuery((current) => current.q === q ? current : { q, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    void listSessions(query, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, Math.ceil(data.total / data.limit));
      if (data.items.length === 0 && query.page > lastPage) {
        setQuery((current) => current === query ? { ...query, page: lastPage } : current);
        return;
      }
      setResult({ query, data });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setFailure({
        query,
        message: error instanceof ApiError ? error.message_vi : "Không tải được lịch sử phiên. Vui lòng thử lại.",
      });
    });
    return () => controller.abort();
  }, [query]);

  const data = result?.query === query ? result.data : undefined;
  const error = failure?.query === query ? failure.message : undefined;
  const latestPage = result?.query.q === query.q ? result.data : undefined;
  const pages = Math.max(1, Math.ceil((latestPage?.total ?? 0) / (latestPage?.limit ?? 20)));
  const reload = () => setQuery((current) => ({ ...current }));

  return (
    <section className="grid min-w-0 gap-3" aria-label="Danh sách phiên">
      <div className="relative max-w-sm">
        <Search aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground" />
        <Input aria-label="Tìm phiên" placeholder="Tìm theo họ tên hoặc mã người bệnh"
          value={input} onChange={(event) => setInput(event.target.value)} className="pl-8" />
      </div>
      <Card aria-busy={!data && !error} className="min-w-0 gap-3 py-3">
        {error ? (
          <div className="grid justify-items-start gap-2 px-3">
            <Alert variant="destructive">{error}</Alert>
            <Button variant="outline" size="sm" onClick={reload}>Thử lại</Button>
          </div>
        ) : !data ? (
          <div role="status" aria-label="Đang tải lịch sử phiên" className="grid gap-2 px-3">
            <Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" />
          </div>
        ) : data.items.length === 0 ? (
          <p role="status" className="px-3 py-4 text-sm text-muted-foreground">
            {query.q ? "Không tìm thấy phiên phù hợp." : "Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu."}
          </p>
        ) : (
          <Table aria-label="Lịch sử phiên" className="min-w-max">
            <TableHeader>
              <TableRow>
                <TableHead>Ngày thực hiện</TableHead><TableHead>Họ và tên</TableHead>
                <TableHead>Mã người bệnh</TableHead><TableHead className="text-right">Số lượt ghi âm</TableHead>
                <TableHead>Trạng thái</TableHead><TableHead>Cập nhật lúc</TableHead>
                <TableHead><span className="sr-only">Thao tác</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((session) => {
                const href = `/sessions/${encodeURIComponent(session.id)}`;
                return (
                  <TableRow key={session.id}>
                    <TableCell>{formatDate(session.exam_date)}</TableCell>
                    <TableCell><Link href={href} className="font-medium hover:underline">{session.patient_name}</Link></TableCell>
                    <TableCell>{session.patient_code}</TableCell>
                    <TableCell className="text-right tabular-nums">{session.utterance_count}</TableCell>
                    <TableCell><StatusBadge status={STATUS_LABEL[session.status]} /></TableCell>
                    <TableCell>{formatExportTime(session.updated_at)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>Mở</Link>
                        <DeleteSessionDialog session={session} onDeleted={reload} disabled={input.trim() !== query.q} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {latestPage && !error && <HistoryPagination page={Math.min(query.page, pages)} pages={pages}
          total={latestPage.total} limit={latestPage.limit}
          onPage={(page) => setQuery((current) => current.page === page ? current : { ...current, page })} />}
      </Card>
    </section>
  );
}
