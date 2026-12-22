/** Route protection rules for `proxy.ts` (D89 items 2, 8, 9). Pure so it can be tested offline. */

export type GuardDecision = "pass" | "redirect-login" | "unauthorized";

/** A browser page navigation. `Sec-Fetch-Mode` is set by the browser; page scripts cannot forge it. */
export function isNavigation(headers: Headers): boolean {
  return headers.get("sec-fetch-mode") === "navigate";
}

const STATIC_FILE = /\.[a-z0-9]{2,5}$/i;

export function guardDecision(pathname: string, signedIn: boolean, navigation: boolean): GuardDecision {
  if (signedIn) return "pass";
  if (pathname === "/api/health") return "pass";
  if (pathname === "/api" || pathname.startsWith("/api/")) return navigation ? "redirect-login" : "unauthorized";
  if (pathname === "/") return "pass"; // public landing page, no patient data (D103)
  if (pathname === "/login" || pathname === "/auth" || pathname.startsWith("/auth/")) return "pass";
  if (pathname.startsWith("/_next/") || STATIC_FILE.test(pathname)) return "pass";
  return "redirect-login";
}
