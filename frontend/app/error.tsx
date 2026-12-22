"use client"; // Error boundaries must be Client Components

import { HistoryLink } from "@/components/common/history-link";
import { PrimaryButton } from "@/components/common/primary-button";
import { PageContainer } from "@/components/layout/page-container";

/** The error itself is not shown: it is English and may carry internal details. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex-1">
      <PageContainer className="grid justify-items-start gap-3 py-6">
        <h1 className="text-xl font-semibold">Đã xảy ra lỗi</h1>
        <p className="text-sm text-muted-foreground">Trang này không hiển thị được. Vui lòng thử lại.</p>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton onClick={() => retry()}>Thử lại</PrimaryButton>
          <HistoryLink />
        </div>
      </PageContainer>
    </main>
  );
}
