"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { primaryButtonClass } from "@/components/common/primary-button";
import { STATUS_LABEL, StatusBadge } from "@/components/session/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

function HistoryTableHead() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        {["Họ và tên", "Ngày thực hiện", "Lượt ghi âm", "Trạng thái", "Cập nhật lúc"].map((label) => (
          <TableHead key={label} className="h-11 text-[13.5px] text-panel-muted">{label}</TableHead>
        ))}
        <TableHead><span className="sr-only">Thao tác</span></TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** The loaded table's headings over rows of the same height. */
function HistorySkeleton() {
  return (
    <div role="status" aria-label="Đang tải lịch sử phiên">
      <Table className="min-w-max">
        <HistoryTableHead />
        <TableBody>
          {[0, 1, 2, 3].map((row) => (
            <TableRow key={row} className="h-[66px] hover:bg-transparent">
              <TableCell>
                <Skeleton className="h-5 w-48" />
                <Skeleton className="mt-1.5 h-3.5 w-24" />
              </TableCell>
              <TableCell><Skeleton className="h-4 w-20" /></TableCell>
              <TableCell><Skeleton className="h-4 w-6" /></TableCell>
              <TableCell><Skeleton className="h-6 w-20 rounded-full" /></TableCell>
              <TableCell><Skeleton className="h-4 w-32" /></TableCell>
              <TableCell />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function SessionHistory({ heading }: { heading?: ReactNode }) {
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
    <section className="grid min-w-0 gap-4" aria-label="Danh sách phiên">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">{heading}</div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-[340px] sm:flex-none">
            <Search aria-hidden className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-panel-muted" />
            <Input aria-label="Tìm phiên" placeholder="Tìm theo họ tên hoặc mã người bệnh"
              value={input} onChange={(event) => setInput(event.target.value)}
              className="h-10 rounded-[6px] border-[#cfd8dd] bg-white pl-9" />
          </div>
          <Link href="/sessions/new" prefetch={false} className={primaryButtonClass()}>
            <Plus aria-hidden /> Phiên mới
          </Link>
        </div>
      </div>
      <div aria-busy={!data && !error} className="grid min-w-0 gap-3">
        {error ? (
          <div className="grid justify-items-start gap-2">
            <Alert variant="destructive">{error}</Alert>
            <Button variant="outline" size="sm" onClick={reload}>Thử lại</Button>
          </div>
        ) : !data ? (
          <HistorySkeleton />
        ) : (
          <Table aria-label="Lịch sử phiên" className="min-w-max">
            <HistoryTableHead />
            <TableBody>
              {data.items.length === 0 && (
                <TableRow className="h-[132px] hover:bg-transparent">
                  {/* Left on phones, where the table is wider than the screen. */}
                  <TableCell colSpan={6} className="text-sm text-muted-foreground sm:text-center">
                    <span role="status">
                      {query.q ? "Không tìm thấy phiên phù hợp." : "Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu."}
                    </span>
                  </TableCell>
                </TableRow>
              )}
              {data.items.map((session) => (
                <TableRow key={session.id} className="h-[66px] tabular-nums">
                  <TableCell>
                    <Link href={`/sessions/${encodeURIComponent(session.id)}`} prefetch={false}
                      className="text-base font-semibold hover:underline">{session.patient_name}</Link>
                    <span className="block text-[13px] text-panel-muted">{session.patient_code}</span>
                  </TableCell>
                  <TableCell>{formatDate(session.exam_date)}</TableCell>
                  <TableCell>{session.utterance_count}</TableCell>
                  <TableCell><StatusBadge status={STATUS_LABEL[session.status]} /></TableCell>
                  <TableCell>{formatExportTime(session.updated_at)}</TableCell>
                  <TableCell className="text-right">
                    <DeleteSessionDialog session={session} onDeleted={reload} disabled={input.trim() !== query.q} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {latestPage && !error && <HistoryPagination page={Math.min(query.page, pages)} pages={pages}
          total={latestPage.total} limit={latestPage.limit}
          onPage={(page) => setQuery((current) => current.page === page ? current : { ...current, page })} />}
      </div>
    </section>
  );
}
