/** Server-only helpers for the same-origin API proxy (D89). */

const UNSAFE_SEGMENT = /[/\\:@]|%2f|%5c|%2e|%3a|%40/i;

/** Absolute backend URL for the catch-all path, or null when the path or the base is unusable. */
export function backendUrl(segments: string[], search: string): URL | null {
  const base = (process.env.BACKEND_API_URL ?? "").trim().replace(/\/+$/, "");
  if (base === "" || segments.length === 0) return null;
  for (const s of segments) {
    if (s === "" || s === "." || s === ".." || UNSAFE_SEGMENT.test(s)) return null;
  }
  try {
    const url = new URL(`${base}/api/${segments.map(encodeURIComponent).join("/")}${search}`);
    return url.origin === new URL(base).origin ? url : null;
  } catch {
    return null;
  }
}

/** Local development and tests only: never true in a production build. */
export function authDisabled(): boolean {
  return process.env.AUTH_PROVIDER === "disabled" && process.env.NODE_ENV !== "production";
}
