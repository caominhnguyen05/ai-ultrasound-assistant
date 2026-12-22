import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** The exam screen's two columns, shared with the loaded workspace so the two cannot drift apart. */
export const WORKSPACE_GRID = "grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]";

/** Placeholder with the same frame as the loaded exam screen: patient bar, recorder, report. */
export function WorkspaceSkeleton() {
  return (
    <PageContainer role="status" aria-label="Đang tải phiên" className="flex flex-col gap-4 py-6">
      <div data-testid="skeleton-patient-bar" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <Skeleton className="h-10 w-52" />
      </div>
      <div data-testid="skeleton-columns" className={WORKSPACE_GRID}>
        <Card className="min-w-0 self-start gap-0">
          <div className="-mt-(--card-spacing) flex items-center gap-4 bg-action-soft px-4 py-4">
            <Skeleton className="size-16 shrink-0 rounded-full bg-action/15" />
            <div className="grid gap-2">
              <Skeleton className="h-5 w-36 bg-action/15" />
              <Skeleton className="h-4 w-28 bg-action/15" />
            </div>
          </div>
          <CardContent className="grid gap-1.5 border-t pt-4">
            <Skeleton className="mb-1.5 h-5 w-32" />
            {[0, 1, 2].map((card) => <Skeleton key={card} className="h-20 rounded-lg bg-panel-card" />)}
          </CardContent>
        </Card>
        <Card className="min-w-0 pt-0">
          <div className="border-b">
            <CardHeader className="gap-2 py-3">
              <Skeleton className="h-6 w-20" />
              <div className="flex flex-wrap gap-1">
                {[0, 1, 2, 3, 4, 5].map((tab) => <Skeleton key={tab} className="h-9 w-24" />)}
              </div>
            </CardHeader>
          </div>
          <CardContent className="grid gap-3">
            <Skeleton className="h-5 w-48" />
            <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((field) => (
                <div key={field} className="grid gap-1.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-10" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
