import { Loader2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RejectedOut, ReportOut } from "@/lib/api/types";
import {
  FIELD_LABELS,
  REJECT_REASON_VI,
  STATUS_CHIP_VI,
  WARNING_CHIP_VI,
  fieldLabel,
} from "@/lib/session/labels";

export function ReportPanel({
  report,
  rejected,
  stale,
  busy = false,
  seqById,
  onRetry,
}: {
  report: ReportOut;
  rejected: RejectedOut[];
  stale: boolean;
  busy?: boolean;
  seqById: Record<string, number>;
  onRetry: () => void;
}) {
  const fields = report.state.fields;
  const newerRejectedSeq = (key: string): number | null => {
    const seqs = rejected
      .filter((r) => r.field === key)
      .map((r) => seqById[r.utterance_id])
      .filter((n): n is number => typeof n === "number");
    return seqs.length > 0 ? Math.max(...seqs) : null;
  };
  return (
    <div className="grid gap-4">
      {busy && (
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Đang cập nhật báo cáo…
        </div>
      )}
      {stale && (
        <Alert variant="destructive">
          <AlertTitle>Báo cáo chưa cập nhật lượt nói mới nhất</AlertTitle>
          <AlertDescription>
            <Button size="sm" variant="outline" onClick={onRetry}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <ul
        data-testid="report-fields"
        aria-busy={busy}
        className={`grid gap-3 transition-opacity ${busy ? "opacity-60" : ""}`}
      >
        {FIELD_LABELS.map(({ key, label }) => {
          const f = fields[key];
          const recorded = f?.status === "recorded" && f.value !== null && f.value !== undefined;
          const needsCheck = recorded && (f.warnings ?? []).includes("newer_value_rejected");
          const newerSeq = needsCheck ? newerRejectedSeq(key) : null;
          return (
            <li key={key} className="grid gap-1 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{label}</span>
                <span className="flex items-center gap-1">
                  {needsCheck && <Badge variant="destructive">{WARNING_CHIP_VI}</Badge>}
                  <Badge variant={recorded ? "secondary" : "outline"}>
                    {recorded ? STATUS_CHIP_VI.recorded : STATUS_CHIP_VI.unrecorded}
                  </Badge>
                </span>
              </div>
              <p className="text-lg">{recorded ? `${f.value} ${f.unit ?? ""}`.trim() : "—"}</p>
              {needsCheck && (
                <p className="text-sm text-destructive">
                  {newerSeq !== null
                    ? `Lượt #${newerSeq} có giá trị khác bị loại`
                    : "Có lượt nói mới hơn bị loại"}
                </p>
              )}
              {recorded &&
                (f.evidence ?? []).map((e) => (
                  <p key={`${e.utterance_id}-${e.quote}`} className="text-sm text-muted-foreground">
                    “{e.quote}” — Lượt nói #{seqById[e.utterance_id] ?? "?"}
                  </p>
                ))}
            </li>
          );
        })}
      </ul>
      {rejected.length > 0 && (
        <Alert>
          <AlertTitle>Giá trị bị loại</AlertTitle>
          <AlertDescription>
            <ul className="grid gap-1">
              {rejected.map((r, i) => (
                <li key={`${r.field}-${r.utterance_id}-${i}`}>
                  {seqById[r.utterance_id] !== undefined && `Lượt #${seqById[r.utterance_id]} — `}
                  {fieldLabel(r.field)}: {r.value ?? "—"} — {REJECT_REASON_VI[r.reason]}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
