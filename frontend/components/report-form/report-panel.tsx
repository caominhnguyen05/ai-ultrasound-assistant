import { Loader2, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { FieldActions, FieldEditor, PatientEditor } from "./field-editor";
import { FieldConflict } from "./field-conflict";
import type { ReportEdits } from "@/lib/session/use-report-edits";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PlaybackSelection } from "@/components/utterances/utterance-list";
import type { FieldValue, RejectedOut, ReportOut } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { formatRejectedValue, splitRejected } from "@/lib/session/rejected";
import {
  ASSESSMENT_FIELDS, CONCLUSION_FIELDS, FUNCTION_FIELDS, MEASUREMENT_FIELDS, REJECT_REASON_VI,
  REPORT_SECTIONS, STATUS_CHIP_VI, TECHNICAL_FIELDS, WARNING_CHIP_VI, WARNING_VI, fieldLabel, fieldMeta,
  formatFieldValue,
} from "@/lib/session/labels";

type EvidenceProps = {
  seqById: Record<string, number>;
  onPlay: (selection: PlaybackSelection) => void;
};

function FieldDetails({
  field, label, newerSeq, seqById, onPlay, children,
}: EvidenceProps & { field: FieldValue; label: string; newerSeq?: number; children?: ReactNode }) {
  const needsCheck = field.warnings?.includes("newer_value_rejected");
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge className="h-auto min-h-5 max-w-full border-foreground/20 whitespace-normal"
        variant={field.status === "recorded" ? "secondary" : "outline"}>
        {STATUS_CHIP_VI[field.status ?? "unrecorded"]}
      </Badge>
      {field.source === "manual" && <Badge variant="outline">Nhập tay</Badge>}
      {field.source === "default" && <Badge variant="outline">Mặc định</Badge>}
      {field.warnings?.filter((w) => WARNING_VI[w]).map((w) => (
        <Badge key={w} variant="outline" className="h-auto min-h-5 max-w-full whitespace-normal">
          {WARNING_VI[w]}
        </Badge>
      ))}
      {needsCheck && (
        <div className="flex w-full flex-wrap items-center gap-2">
          <Badge variant="destructive">{WARNING_CHIP_VI}</Badge>
          <span className="text-sm text-destructive">
            {newerSeq === undefined
              ? "Có lượt nói mới hơn bị loại"
              : `Lượt #${newerSeq} có giá trị khác bị loại`}
          </span>
        </div>
      )}
      {children}
      {(field.source === "manual" ? field.reviewed : field.evidence)?.map((e, index) => {
        const seq = seqById[e.utterance_id];
        if (seq === undefined) {
          return <p key={`${e.utterance_id}-${index}`} className="w-full text-sm">“{e.quote}”</p>;
        }
        return (
          <Button
            key={`${e.utterance_id}-${index}`}
            variant="ghost"
            size="sm"
            className="min-h-10 px-1.5 sm:px-2.5"
            aria-label={`Nghe lượt #${seq}, ${label}, “${e.quote}”`}
            onClick={() => onPlay({ utteranceId: e.utterance_id, quote: e.quote })}
          >
            <Play aria-hidden /> <span className="hidden sm:inline">Nghe lượt</span> #{seq}
          </Button>
        );
      })}
    </div>
  );
}

function Section({ index, children }: { index: number; children: ReactNode }) {
  const { id, title } = REPORT_SECTIONS[index];
  return (
    <section aria-labelledby={`report-${id}`} className="grid min-w-0 grid-cols-1 gap-3 border-t pt-4">
      <h3 id={`report-${id}`} tabIndex={-1}
        className="scroll-mt-[var(--report-scroll-offset,calc(4rem+var(--app-header-h)))] text-sm font-semibold">
        {id}. {title}
      </h3>
      {children}
    </section>
  );
}

function RejectedLine({ item, seqById }: { item: RejectedOut; seqById: Record<string, number> }) {
  const seq = seqById[item.utterance_id];
  return (
    <>
      {seq !== undefined && `Lượt #${seq} — `}
      {fieldLabel(item.field)}: {formatRejectedValue(item)} — {REJECT_REASON_VI[item.reason]}
    </>
  );
}

function RejectedNotice({
  rejected, fields, seqById, onPlay,
}: EvidenceProps & { rejected: RejectedOut[]; fields: Record<string, FieldValue> }) {
  const [showHistory, setShowHistory] = useState(false);
  const { review, history } = splitRejected(rejected, fields, seqById);
  const key = (r: RejectedOut, i: number) => `${r.field}-${r.utterance_id}-${i}`;
  return (
    <>
      {review.length > 0 && (
        <Alert>
          <AlertTitle>Cần xem ({review.length})</AlertTitle>
          <AlertDescription>
            <p>Giá trị bị loại chưa có lượt nói mới hơn thay thế. Nghe lại và nhập tay nếu cần.</p>
            <ul className="grid gap-1">
              {review.map((r, i) => {
                const seq = seqById[r.utterance_id];
                return (
                  <li key={key(r, i)} className="flex flex-wrap items-center gap-x-2">
                    <span><RejectedLine item={r} seqById={seqById} /></span>
                    {seq !== undefined && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-10 px-1.5 sm:px-2.5"
                        aria-label={`Nghe lượt #${seq}, ${fieldLabel(r.field)}, “${r.quote}”`}
                        onClick={() => onPlay({ utteranceId: r.utterance_id, quote: r.quote })}
                      >
                        <Play aria-hidden /> <span className="hidden sm:inline">Nghe lượt</span> #{seq}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {history.length > 0 && (
        <div className="grid gap-1 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-medium">Lịch sử</h4>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-10"
              aria-expanded={showHistory}
              onClick={() => setShowHistory((v) => !v)}
            >
              {showHistory ? "Ẩn" : `Xem tất cả (${history.length})`}
            </Button>
          </div>
          {showHistory && (
            <ul className="grid gap-1 text-muted-foreground">
              {history.map((r, i) => (
                <li key={key(r, i)}><RejectedLine item={r} seqById={seqById} /></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

// Target of the finalize dialog's field links: below the pinned report header, highlighted after a
// jump. The highlight is drawn inside the row because the table clips anything outside it.
const ANCHOR = "scroll-mt-[var(--report-scroll-offset,calc(4rem+var(--app-header-h)))] outline-none "
  + "data-jumped:bg-action-soft! data-jumped:shadow-[inset_3px_0_0_var(--action)]";

function displayValue(key: string, field: FieldValue) {
  return formatFieldValue(field, fieldMeta(key));
}

export function ReportPanel({
  report, rejected, stale, busy = false, seqById, onRetry, onPlay, edits, saveStatus,
}: EvidenceProps & {
  report: ReportOut;
  edits?: ReportEdits;
  rejected: RejectedOut[];
  stale: boolean;
  busy?: boolean;
  saveStatus?: string;
  onRetry: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState(REPORT_SECTIONS[0].id);

  useEffect(() => {
    const panel = panelRef.current;
    const header = headerRef.current;
    if (!panel || !header) return;
    const headings = Array.from(panel.querySelectorAll<HTMLHeadingElement>("h3[id^='report-']"));
    let frame = 0;

    const scheduleUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const bounds = header.getBoundingClientRect();
        panel.style.setProperty("--report-scroll-offset", `calc(${bounds.height + 8}px + var(--app-header-h))`);
        const readingLine = bounds.bottom + 9;
        let current = headings[0];
        for (const heading of headings) {
          if (heading.getBoundingClientRect().top > readingLine) break;
          current = heading;
        }

        const page = document.scrollingElement;
        if (page && page.scrollTop > 0 && page.scrollHeight - page.clientHeight - page.scrollTop <= 2) {
          // Near the end, a short section may be visible without reaching the header.
          const visible = headings.filter((heading) => {
            const { top } = heading.getBoundingClientRect();
            return top > readingLine && top < window.innerHeight;
          });
          current = visible.find((heading) => `#${heading.id}` === window.location.hash)
            ?? visible.at(-1) ?? current;
        }
        if (current) setActiveSection(current.id.slice("report-".length));
      });
    };

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleUpdate);
    observer?.observe(header);
    for (const heading of headings) {
      if (heading.parentElement) observer?.observe(heading.parentElement);
    }
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("hashchange", scheduleUpdate);
    scheduleUpdate();
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("hashchange", scheduleUpdate);
    };
  }, []);

  const { fields, section_i: patient } = report.state;
  const measurements = MEASUREMENT_FIELDS.filter(({ key }) => edits || fields[key]);
  const current = (key: string): FieldValue => fields[key] ?? { status: "unrecorded" };
  function editor(key: string) {
    const meta = fieldMeta(key);
    return edits && meta ? <FieldEditor meta={meta} field={current(key)} edits={edits} />
      : displayValue(key, current(key));
  }
  const patientDetails = [
    ["Họ và tên", patient.patient_name], ["Mã người bệnh", patient.patient_code],
    ["Ngày sinh", patient.birth_date && formatDate(patient.birth_date)],
    ["Giới tính", patient.sex], ["Địa chỉ", patient.address], ["Số điện thoại", patient.phone],
    ["Chẩn đoán/Chỉ định", patient.indication], ["Bác sĩ chỉ định", patient.referring_doctor],
  ];

  function details(key: string, label: string, field: FieldValue) {
    const newerSeq = rejected.reduce<number | undefined>((latest, item) => {
      const seq = seqById[item.utterance_id];
      return item.field === key && seq !== undefined ? Math.max(latest ?? seq, seq) : latest;
    }, undefined);
    const meta = fieldMeta(key);
    return (
      <div className="min-w-0">
        <FieldDetails {...{ field, label, newerSeq, seqById, onPlay }}>
          {edits && meta && <FieldActions meta={meta} edits={edits} note={report.state.notes?.[key + "_note"]} />}
        </FieldDetails>
        {edits && meta && <FieldConflict {...{ field, meta, edits, seqById, onPlay }} />}
      </div>
    );
  }

  function textFields(group: { key: string; label: string }[]) {
    const entries = group.filter(({ key }) => edits || fields[key]);
    if (!entries.length) return null;
    return (
      <dl className="divide-y">
        {entries.map(({ key, label }) => (
          <div key={key} id={`field-${key}`} tabIndex={-1}
            className={`grid min-w-0 grid-cols-1 gap-1 py-2 first:pt-0 data-jumped:-mx-2 data-jumped:px-2 ${ANCHOR}`}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{editor(key)}</dd>
            <dd>{details(key, label, current(key))}</dd>
          </div>
        ))}
      </dl>
    );
  }

  const empty = <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>;
  return (
    <div ref={panelRef} className="min-w-0">
      <div ref={headerRef} className="sticky top-[var(--app-header-h)] z-10 rounded-t-xl border-b bg-card">
        <CardHeader className="gap-2 py-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Báo cáo</CardTitle>
            {saveStatus !== undefined && (
              <span role="status" className="text-sm text-muted-foreground">{saveStatus}</span>
            )}
          </div>
          <nav aria-label="Các mục báo cáo" className="flex flex-wrap gap-1">
            {REPORT_SECTIONS.map(({ id, short }) => (
              <a key={id} href={`#report-${id}`} aria-current={id === activeSection ? "location" : undefined}
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "min-h-9 aria-[current=location]:bg-action-soft aria-[current=location]:text-action",
                })}>
                {id}. {short}
              </a>
            ))}
          </nav>
        </CardHeader>
      </div>
      <CardContent className="grid min-w-0 grid-cols-1 gap-4 pt-4">
        {busy && (
          <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            Đang cập nhật báo cáo…
          </div>
        )}
        {stale && (
          <Alert variant="destructive">
            <AlertTitle>Báo cáo chưa cập nhật lượt nói mới nhất</AlertTitle>
            <AlertDescription>
              <Button size="sm" variant="outline" onClick={onRetry}>Thử lại</Button>
            </AlertDescription>
          </Alert>
        )}
        <div data-testid="report-fields" aria-busy={busy} className="grid min-w-0 grid-cols-1 gap-5">
          <Section index={0}>
            {edits ? <PatientEditor patient={patient} edits={edits} /> : <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
              {patientDetails.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="wrap-anywhere">{value || "—"}</dd>
                </div>
              ))}
            </dl>}
          </Section>
          <Section index={1}>{textFields(TECHNICAL_FIELDS) ?? empty}</Section>
          <Section index={2}>
            {measurements.length > 0 && (
              <Table className="table-fixed" aria-labelledby="report-III">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[36%] whitespace-normal">Thông số</TableHead>
                    <TableHead className="w-[25%] text-right whitespace-normal">Kết quả</TableHead>
                    <TableHead className="whitespace-normal">Trạng thái / Nguồn</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {measurements.map(({ key, label, short }) => (
                    <TableRow key={key} id={`field-${key}`} tabIndex={-1} className={ANCHOR}>
                      <TableCell className="align-top whitespace-normal wrap-anywhere">
                        {short && <span className="block font-semibold">{short}</span>}
                        <span className={short ? "text-muted-foreground" : "font-medium"}>{label}</span>
                      </TableCell>
                      <TableCell className="text-right align-top font-medium tabular-nums whitespace-normal wrap-anywhere">
                        {editor(key)}
                        {current(key).original && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            (đọc: {current(key).original})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="align-top whitespace-normal wrap-anywhere">
                        {details(key, label, current(key))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {textFields(FUNCTION_FIELDS) ?? (measurements.length === 0 ? empty : null)}
          </Section>
          <Section index={3}>{textFields(ASSESSMENT_FIELDS) ?? empty}</Section>
          <Section index={4}>{textFields(CONCLUSION_FIELDS) ?? empty}</Section>
          <Section index={5}>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt>Bác sĩ thực hiện</dt><dd className="text-muted-foreground">—</dd></div>
              <div><dt>Bác sĩ đọc kết quả</dt><dd className="text-muted-foreground">—</dd></div>
            </dl>
          </Section>
        </div>
        <RejectedNotice {...{ rejected, fields, seqById, onPlay }} />
      </CardContent>
    </div>
  );
}
