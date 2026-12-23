import { cache, Suspense, type ReactNode } from "react";

import { auth0 } from "@/lib/auth/auth0";
import { authDisabled } from "@/lib/auth/backend";
import { getProfile } from "@/lib/auth/profile";
import { isAdminSession } from "@/lib/auth/role";

export type Viewer = { signedIn: false } | { signedIn: true; name?: string; admin?: true };

/** Who is looking at the landing page. One session read per request. */
export const getViewer = cache(async (): Promise<Viewer> => {
  if (authDisabled()) return { signedIn: true };
  const session = await auth0.getSession();
  if (!session) return { signedIn: false };
  return { signedIn: true, name: getProfile(session.user).displayName, ...(isAdminSession(session) && { admin: true }) };
});

async function Resolved({ children }: { children: (viewer: Viewer) => ReactNode }) {
  return children(await getViewer());
}

/** Renders `children` for the viewer. Until the session is read, the visitor version holds the
 *  space but stays hidden, so a signed-in doctor never sees "Đăng nhập" flash by. */
export function ForViewer({ children }: { children: (viewer: Viewer) => ReactNode }) {
  return (
    <Suspense fallback={<div className="invisible contents">{children({ signedIn: false })}</div>}>
      <Resolved>{children}</Resolved>
    </Suspense>
  );
}
