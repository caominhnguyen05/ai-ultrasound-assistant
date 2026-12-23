/** Reads the admin permission from the session's access token, on the server, to choose what to
 *  show and where to send someone (D109). Not a security check: the backend verifies the token. */
export function isAdminSession(session: { tokenSet?: { accessToken?: string } } | null): boolean {
  try {
    const payload = session?.tokenSet?.accessToken?.split(".")[1] ?? "";
    const { permissions } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(permissions) && permissions.includes("manage:accounts");
  } catch {
    return false;
  }
}
