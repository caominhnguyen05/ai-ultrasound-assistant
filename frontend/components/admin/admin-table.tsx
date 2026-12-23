import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const ADMIN_PAGE_SIZE = 15;

type Columns = { columns: string[]; menuColumn?: string };

/** The one table style of the admin pages: full width, one line a row. `menuColumn` names a last
 *  column whose heading only screen readers get. */
export function AdminTable({ label, columns, menuColumn, children }: Columns & { label?: string; children: ReactNode }) {
  return (
    <Table aria-label={label} className="min-w-max">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {columns.map((column) => (
            <TableHead key={column} className="h-9 text-[13px] text-panel-muted">{column}</TableHead>
          ))}
          {menuColumn && <TableHead className="h-9"><span className="sr-only">{menuColumn}</span></TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}

export function AdminTableRow({ children }: { children: ReactNode }) {
  return <TableRow className="h-10 tabular-nums *:py-1">{children}</TableRow>;
}

export function AdminTableSkeleton({ label, columns, menuColumn }: Columns & { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <AdminTable columns={columns} menuColumn={menuColumn}>
        {[0, 1, 2, 3].map((row) => (
          <AdminTableRow key={row}>
            {columns.map((column) => <TableCell key={column}><Skeleton className="h-4 w-28" /></TableCell>)}
            {menuColumn && <TableCell />}
          </AdminTableRow>
        ))}
      </AdminTable>
    </div>
  );
}
