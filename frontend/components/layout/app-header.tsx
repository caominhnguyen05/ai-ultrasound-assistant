import { FlaskConical, HeartPulse } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";

import { NewSessionLink } from "./new-session-link";
import { PageContainer } from "./page-container";

const TITLE = "Trợ lý báo cáo siêu âm tim";

/** App header (D85): brand link home, synthetic-data marker, "Phiên mới". Not sticky:
 *  the report panel keeps its own sticky section bar. */
export function AppHeader() {
  return (
    <header className="border-b bg-background">
      <PageContainer className="flex h-14 items-center justify-between gap-4">
        <Link href="/" aria-label={TITLE}
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <span aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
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
            <NewSessionLink />
          </Suspense>
        </div>
      </PageContainer>
    </header>
  );
}
