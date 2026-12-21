import { AppHeader } from "@/components/layout/app-header";
import { auth0 } from "@/lib/auth/auth0";
import { authDisabled } from "@/lib/auth/backend";

/** Reads the session on the server and renders the header for it. */
export async function AuthHeader() {
  if (authDisabled()) return <AppHeader auth="off" />;
  const session = await auth0.getSession();
  return <AppHeader auth={session ? "in" : "out"} />;
}
