import type { HeaderUser } from "@/components/layout/app-header";

/** Auth0 puts the email in `name` when the account has no real name. */
export function getProfile(user?: HeaderUser) {
  const email = user?.email?.trim() || undefined;
  const name = user?.name?.trim() || undefined;
  const hasName = Boolean(name && name !== email);
  const displayName = (hasName ? name : user?.nickname?.trim() || email?.split("@")[0]) || undefined;
  return { email, hasName, displayName };
}
