import { Suspense } from "react";

import { Workspace } from "@/components/session/workspace";
import { WorkspaceSkeleton } from "@/components/session/workspace-skeleton";

async function WorkspaceForSession({ params }: Pick<PageProps<"/sessions/[id]">, "params">) {
  const { id } = await params;
  return <Workspace sessionId={id} />;
}

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<WorkspaceSkeleton />}>
        <WorkspaceForSession params={params} />
      </Suspense>
    </main>
  );
}
