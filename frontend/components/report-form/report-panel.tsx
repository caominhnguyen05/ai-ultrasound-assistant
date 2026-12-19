import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RejectedOut, ReportOut } from "@/lib/api/types";
import {
  FIELD_LABELS,
  REJECT_REASON_VI,
  STATUS_CHIP_VI,
  fieldLabel,
} from "@/lib/session/labels";

export function ReportPanel({
  report,
  rejected,
  stale,
  seqById,
  onRetry,
}: {
  report: ReportOut;
  rejected: RejectedOut[];
  stale: boolean;
  seqById: Record<string, number>;
  onRetry: () => void;
}) {
  const fields = report.state.fields;
  return (
    <div className="grid gap-4">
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
      <ul className="grid gap-3">
        {FIELD_LABELS.map(({ key, label }) => {
          const f = fields[key];
          const recorded = f?.status === "recorded" && f.value !== null && f.value !== undefined;
          return (
            <li key={key} className="grid gap-1 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{label}</span>
                <Badge variant={recorded ? "secondary" : "outline"}>
                  {recorded ? STATUS_CHIP_VI.recorded : STATUS_CHIP_VI.unrecorded}
                </Badge>
              </div>
              <p className="text-lg">{recorded ? `${f.value} ${f.unit ?? ""}`.trim() : "—"}</p>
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
