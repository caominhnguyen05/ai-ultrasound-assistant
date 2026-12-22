import type { Metadata } from "next";
import { Suspense } from "react";

import { SignedInRedirect } from "@/components/auth/signed-in-redirect";
import { PageContainer } from "@/components/layout/page-container";
import { primaryButtonClass } from "@/components/common/primary-button";

export const metadata: Metadata = { title: "Đăng nhập – Trợ lý báo cáo siêu âm tim" };

export default function LoginPage() {
  return (
    <main className="flex-1">
      <PageContainer className="grid justify-items-center gap-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Trợ lý báo cáo siêu âm tim</h1>
        <p className="text-muted-foreground">Đăng nhập để sử dụng ứng dụng.</p>
        {/* A plain anchor: /auth/login is served by the Auth0 SDK, not by a page (client routing breaks it). */}
        <a href="/auth/login?returnTo=/sessions" className={primaryButtonClass()}>Đăng nhập</a>
        <Suspense fallback={null}>
          <SignedInRedirect />
        </Suspense>
      </PageContainer>
    </main>
  );
}
