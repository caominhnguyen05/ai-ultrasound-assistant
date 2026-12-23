import { request } from "./client";
import type { Me } from "./types";

/** Who is signed in, and whether they are an admin. Never leaves the page for a locked account:
 *  the blocked page's own header makes this call too. */
export function getMe(): Promise<Me> {
  return request<Me>("/api/me", { cache: "no-store" }, { redirectBlocked: false });
}
