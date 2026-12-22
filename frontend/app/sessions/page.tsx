import type { Metadata } from "next";

import { SessionHistory } from "@/components/history/session-history";
import { HealthIndicator } from "@/components/layout/health-indicator";
import { PageContainer } from "@/components/layout/page-container";
import { getApiBaseUrl } from "@/lib/config";

export const metadata: Metadata = { title: "Lịch sử phiên – Trợ lý báo cáo siêu âm tim" };

export default function SessionsPage() {
  return (
    <main className="flex-1">
      <PageContainer className="grid gap-4 py-6">
        <SessionHistory heading={<>
          <h1 className="text-2xl font-bold">Lịch sử phiên</h1>
          <HealthIndicator baseUrl={getApiBaseUrl()} />
        </>} />
      </PageContainer>
    </main>
  );
}
