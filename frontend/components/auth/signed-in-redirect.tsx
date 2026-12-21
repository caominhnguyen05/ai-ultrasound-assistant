import { redirect } from "next/navigation";

import { auth0 } from "@/lib/auth/auth0";
import { authDisabled } from "@/lib/auth/backend";

/** A signed-in user has no use for the login screen (D89 item 2). */
export async function SignedInRedirect() {
  if (authDisabled()) redirect("/sessions");
  if (await auth0.getSession()) redirect("/sessions");
  return null;
}
