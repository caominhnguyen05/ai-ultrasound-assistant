"use client";

import { ChevronDown, History } from "lucide-react";
import { Fragment } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportDownloadUrl } from "@/lib/api/client";
import type { ExportOut } from "@/lib/api/types";
import { formatExportTime } from "@/lib/session/finalize";

/** SPEC §2.5: every export stays downloadable; older versions are labelled "Bản cũ" (D59). */
export function ExportsMenu({
  sessionId, exports, currentVersion,
}: {
  sessionId: string;
  exports: ExportOut[];
  currentVersion: number;
}) {
  if (exports.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="min-h-10" />}>
        <History aria-hidden /> Các bản đã xuất <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuGroup>
          {exports.map((e, i) => (
            <Fragment key={e.id}>
              {i > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem className="justify-between gap-3 whitespace-nowrap tabular-nums"
                render={<a href={exportDownloadUrl(sessionId, e.id) ?? undefined} />}>
                {formatExportTime(e.created_at)} · v{e.version}
                {e.version !== currentVersion && <Badge variant="outline">Bản cũ</Badge>}
              </DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
