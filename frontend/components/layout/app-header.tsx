import { FlaskConical, HeartPulse } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";

import { HistoryLink } from "./history-link";
import { NewSessionLink } from "./new-session-link";
import { PageContainer } from "./page-container";

const TITLE = "Trợ lý báo cáo siêu âm tim";

/** App header (D85): brand link home, synthetic-data marker, "Phiên mới". Sticky at the top
 *  (height `--app-header-h`); the report tab bar and recorder panel sit below it. */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 h-14 border-b bg-background">
      <PageContainer className="flex h-full items-center justify-between gap-4">
        <Link href="/sessions" aria-label={TITLE}
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <span aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
            <HeartPulse className="size-4" />
          </span>
          <span className="truncate font-semibold tracking-tight">{TITLE}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="outline" className="hidden text-muted-foreground sm:inline-flex">
            <FlaskConical aria-hidden /> Dữ liệu giả lập
          </Badge>
          {/* usePathname() must stream inside Suspense (blocking-prerender-client-hook). */}
          <Suspense fallback={null}>
            <HistoryLink />
            <NewSessionLink />
          </Suspense>
        </div>
      </PageContainer>
    </header>
  );
}
