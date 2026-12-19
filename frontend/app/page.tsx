import Link from "next/link";

import { HealthIndicator } from "@/components/layout/health-indicator";
import { buttonVariants } from "@/components/ui/button";
import { getApiBaseUrl } from "@/lib/config";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-semibold">Trợ lý báo cáo siêu âm tim</h1>
      <div>
        <HealthIndicator baseUrl={getApiBaseUrl()} />
      </div>
      <div>
        <Link href="/sessions/new" className={buttonVariants()}>
          Phiên mới
        </Link>
      </div>
    </main>
  );
}
