import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";

import { SessionHistory } from "@/components/history/session-history";
import { HealthIndicator } from "@/components/layout/health-indicator";
import { PageContainer } from "@/components/layout/page-container";
import { primaryButtonClass } from "@/components/common/primary-button";
import { getApiBaseUrl } from "@/lib/config";

export const metadata: Metadata = { title: "Lịch sử phiên – Trợ lý báo cáo siêu âm tim" };

export default function SessionsPage() {
  return (
    <main className="flex-1">
      <PageContainer className="grid gap-4 py-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap">
          <h1 className="text-xl font-semibold">Lịch sử phiên</h1>
          <div className="col-span-2 col-start-1 row-start-2">
            <HealthIndicator baseUrl={getApiBaseUrl()} />
          </div>
          <Link href="/sessions/new" className={primaryButtonClass("col-start-2 row-start-1 sm:ml-auto")}>
            <Plus aria-hidden /> Phiên mới
          </Link>
        </div>
        <SessionHistory />
      </PageContainer>
    </main>
  );
}
