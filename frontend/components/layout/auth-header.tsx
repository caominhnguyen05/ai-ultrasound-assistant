import { AppHeader } from "@/components/layout/app-header";
import { auth0 } from "@/lib/auth/auth0";
import { authDisabled } from "@/lib/auth/backend";
import { isAdminSession } from "@/lib/auth/role";

/** Reads the session on the server and renders the header for it. */
export async function AuthHeader() {
  if (authDisabled()) return <AppHeader auth="off" />;
  const session = await auth0.getSession();
  if (!session) return <AppHeader auth="out" />;
  return (
    <AppHeader
      auth="in"
      admin={isAdminSession(session)}
      user={{
        name: session.user.name,
        nickname: session.user.nickname,
        email: session.user.email,
      }}
    />
  );
}
