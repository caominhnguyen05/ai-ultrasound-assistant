import type { Metadata } from "next";
import { Suspense } from "react";

import { BlockedMessage } from "@/components/auth/blocked-message";
import { primaryButtonClass } from "@/components/common/primary-button";
import { PageContainer } from "@/components/layout/page-container";

export const metadata: Metadata = { title: "Không thể truy cập – Trợ lý báo cáo siêu âm tim" };

export default function AccountBlockedPage() {
  return (
    <main className="flex-1">
      <PageContainer className="grid justify-items-center gap-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Không thể truy cập</h1>
        <Suspense fallback={null}>
          <BlockedMessage />
        </Suspense>
        {/* A plain anchor: /auth/logout is served by the Auth0 SDK, not by a page. */}
        <a href="/auth/logout" className={primaryButtonClass()}>Đăng xuất</a>
      </PageContainer>
    </main>
  );
}
