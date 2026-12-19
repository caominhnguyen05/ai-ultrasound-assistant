"use client";

import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { fetchHealth, type HealthResult } from "@/lib/api/health";

type State = { kind: "checking" } | { kind: "unconfigured" } | HealthResult;

const TEXT: Record<State["kind"], string> = {
  checking: "Đang kiểm tra kết nối… (lần đầu có thể mất đến 1 phút)",
  unconfigured: "Chưa cấu hình địa chỉ máy chủ",
  ok: "Máy chủ: hoạt động · CSDL: hoạt động",
  db_error: "Máy chủ: hoạt động · CSDL: lỗi",
  unreachable: "Không kết nối được máy chủ",
};

const VARIANT: Record<State["kind"], "default" | "secondary" | "destructive" | "outline"> = {
  checking: "secondary",
  unconfigured: "outline",
  ok: "default",
  db_error: "destructive",
  unreachable: "destructive",
};

export function HealthIndicator({
  baseUrl,
  fetchImpl,
}: {
  baseUrl: string | null;
  fetchImpl?: typeof fetch;
}) {
  const [result, setResult] = useState<HealthResult | null>(null);

  useEffect(() => {
    if (baseUrl === null) return;
    let cancelled = false;
    fetchHealth(baseUrl, fetchImpl).then((r) => {
      if (!cancelled) setResult(r);
    });
    return () => {
      cancelled = true;
    };
  }, [baseUrl, fetchImpl]);

  const state: State = baseUrl === null ? { kind: "unconfigured" } : (result ?? { kind: "checking" });

  return (
    <Badge variant={VARIANT[state.kind]} role="status" className="h-auto whitespace-normal py-1">
      {TEXT[state.kind]}
    </Badge>
  );
}
