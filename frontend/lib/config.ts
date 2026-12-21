/** The browser calls its own origin: the Next.js route handler `app/api/[...path]` adds the Auth0
 *  token and forwards to BACKEND_API_URL (D89). So API URLs are relative. */
export function getApiBaseUrl(): string {
  return "";
}
