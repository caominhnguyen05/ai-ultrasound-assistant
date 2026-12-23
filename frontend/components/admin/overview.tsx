"use client";

import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getOverview } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import type { Overview, Share } from "@/lib/api/types";

const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-4";

function formatShare({ failed, total }: Share): string {
  if (total === 0) return "Chưa có dữ liệu";
  const percent = ((failed / total) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  return `${percent}% (${failed}/${total})`;
}

function Tiles({ items }: { items: [label: string, value: string | number][] }) {
  return (
    <dl className={GRID}>
      {items.map(([label, value]) => (
        <Card key={label} className="gap-1 px-4">
          <dt className="text-[13.5px] text-panel-muted">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function AdminOverview() {
  const [data, setData] = useState<Overview>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getOverview().then(
      (overview) => { if (active) setData(overview); },
      (error: unknown) => {
        if (active) setError(error instanceof ApiError ? error.message_vi : "Không tải được số liệu. Vui lòng thử lại.");
      },
    );
    return () => { active = false; };
  }, [attempt]);

  if (error) {
    return (
      <div className="grid justify-items-start gap-2">
        <Alert variant="destructive">{error}</Alert>
        <Button variant="outline" size="sm" onClick={() => { setError(undefined); setAttempt((n) => n + 1); }}>Thử lại</Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div role="status" aria-label="Đang tải số liệu" className={GRID}>
        {[0, 1, 2, 3].map((tile) => <Skeleton key={tile} className="h-[86px] rounded-xl" />)}
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h2 className="text-base font-semibold">Hiện tại</h2>
        <Tiles items={[
          ["Tài khoản hoạt động", data.active_accounts],
          ["Tài khoản đã khóa", data.locked_accounts],
          ["Lượt ghi âm hôm nay", `${data.utterances_today}/${data.daily_cap}`],
        ]} />
      </section>
      <section className="grid gap-3">
        <div>
          <h2 className="text-base font-semibold">30 ngày gần nhất</h2>
          <p className="text-sm text-muted-foreground">Số liệu 30 ngày gần nhất, không gồm các phiên đã xóa.</p>
        </div>
        <Tiles items={[
          ["Phiên đã tạo", data.sessions_30d],
          ["Báo cáo đã xuất", data.exports_30d],
          ["Lỗi nhận dạng giọng nói", formatShare(data.asr)],
          ["Lỗi điền báo cáo", formatShare(data.extraction)],
        ]} />
      </section>
    </div>
  );
}
