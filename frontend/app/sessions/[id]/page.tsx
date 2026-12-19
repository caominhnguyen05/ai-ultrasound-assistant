import { Suspense } from "react";

import { Workspace } from "@/components/session/workspace";
import { Skeleton } from "@/components/ui/skeleton";

async function WorkspaceForSession({ params }: Pick<PageProps<"/sessions/[id]">, "params">) {
  const { id } = await params;
  return <Workspace sessionId={id} />;
}

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<Skeleton className="mx-auto mt-6 h-10 w-72" />}>
        <WorkspaceForSession params={params} />
      </Suspense>
    </main>
  );
}
