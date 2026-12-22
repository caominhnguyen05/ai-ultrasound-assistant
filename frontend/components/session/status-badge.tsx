import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import type { SessionSummary } from "@/lib/api/types";
import type { SessionStatus } from "@/lib/session/finalize";

export const STATUS_LABEL: Record<SessionSummary["status"], SessionStatus> = {
  draft: "Nháp",
  exported: "Đã xuất",
  edited_after_export: "Đã sửa sau khi xuất",
};

const STATUS_STYLE: Record<SessionStatus, string> = {
  "Nháp": "",
  "Đã xuất": "bg-[#e9eefc] text-foreground",
  "Đã sửa sau khi xuất": "border-transparent bg-[#ffe9bf] text-[#5b3c00]",
};

export function StatusBadge({ status, className }: { status: SessionStatus; className?: string }) {
  return (
    <Badge variant={status === "Đã xuất" ? "secondary" : "outline"} data-status={status}
      className={cn("h-auto rounded-[14px] px-3 py-1 text-[13.5px]", STATUS_STYLE[status], className)}>
      {status}
    </Badge>
  );
}
