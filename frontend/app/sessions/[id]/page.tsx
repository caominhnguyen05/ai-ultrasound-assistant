import { Suspense } from "react";

import { PageContainer } from "@/components/layout/page-container";
import { Workspace } from "@/components/session/workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function WorkspaceForSession({ params }: Pick<PageProps<"/sessions/[id]">, "params">) {
  const { id } = await params;
  return <Workspace sessionId={id} />;
}

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<PageContainer className="py-6"><Skeleton className="h-10 w-72" /></PageContainer>}>
        <WorkspaceForSession params={params} />
      </Suspense>
    </main>
  );
}
