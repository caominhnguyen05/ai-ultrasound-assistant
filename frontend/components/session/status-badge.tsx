import { Badge } from "@/components/ui/badge";
import type { SessionSummary } from "@/lib/api/types";
import type { SessionStatus } from "@/lib/session/finalize";

export const STATUS_LABEL: Record<SessionSummary["status"], SessionStatus> = {
  draft: "Nháp",
  exported: "Đã xuất",
  edited_after_export: "Đã sửa sau khi xuất",
};

export function StatusBadge({ status, className }: { status: SessionStatus; className?: string }) {
  return <Badge variant={status === "Đã xuất" ? "secondary" : "outline"} className={className}>{status}</Badge>;
}
