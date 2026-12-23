import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";

export function pageWindow(page: number, pages: number): (number | "gap")[] {
  const visible = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((number) => number >= 1 && number <= pages).sort((a, b) => a - b);
  return visible.flatMap((number, index) =>
    index > 0 && number - visible[index - 1] > 1 ? ["gap", number] : [number],
  );
}

type Props = { page: number; pages: number; total: number; limit: number; onPage: (page: number) => void;
  /** What is counted, and the name of this pagination. */
  noun?: string; label?: string };

export function HistoryPagination({ page, pages, total, limit, onPage, noun = "phiên", label = "Phân trang lịch sử" }: Props) {
  if (total <= limit) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 pt-3">
      <p className="text-sm text-muted-foreground">
        Hiển thị {(page - 1) * limit + 1}–{Math.min(page * limit, total)} trên {total} {noun}
      </p>
      <Pagination aria-label={label} className="mx-0 w-auto max-w-full justify-start">
        <PaginationContent className="flex-wrap">
          <PaginationItem>
            <Button aria-label="Trước" size="sm" variant="ghost" disabled={page === 1} onClick={() => onPage(page - 1)}>
              <ChevronLeft aria-hidden /><span className="hidden sm:inline">Trước</span>
            </Button>
          </PaginationItem>
          {pageWindow(page, pages).map((number, index) => (
            <PaginationItem key={number === "gap" ? `gap-${index}` : number}>
              {number === "gap" ? <PaginationEllipsis /> : (
                <Button aria-label={`Trang ${number}`} aria-current={page === number ? "page" : undefined}
                  variant={page === number ? "outline" : "ghost"} size="icon-sm" onClick={() => onPage(number)}>
                  {number}
                </Button>
              )}
            </PaginationItem>
          ))}
          <PaginationItem>
            <Button aria-label="Sau" size="sm" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
              <span className="hidden sm:inline">Sau</span><ChevronRight aria-hidden />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
