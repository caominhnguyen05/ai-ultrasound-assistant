import { NextResponse, type NextRequest } from "next/server";

import { auth0 } from "@/lib/auth/auth0";
import { authDisabled } from "@/lib/auth/backend";
import { guardDecision, isNavigation } from "@/lib/auth/guard";
import { isAdminSession } from "@/lib/auth/role";

/** Mounts /auth/login, /auth/callback, /auth/logout (Auth0 SDK) and keeps every page and API
 *  address behind a login (D89). Logged-out fetches get 401 JSON; address-bar visits go to /login. */
export async function proxy(request: NextRequest) {
  // Local development without login: no Auth0 values exist, so the SDK must not be touched.
  if (authDisabled()) return NextResponse.next();
  const authResponse = await auth0.middleware(request);

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/auth/")) return authResponse;

  const session = await auth0.getSession(request);
  const signedIn = session !== null;
  // Login leads to /sessions; an admin has no exam pages and goes to their own instead (D109).
  if (/^\/sessions(\/|$)/.test(pathname) && isAdminSession(session)) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  switch (guardDecision(pathname, signedIn, isNavigation(request.headers))) {
    case "redirect-login":
      return NextResponse.redirect(new URL("/login", request.url));
    case "unauthorized":
      return NextResponse.json({ code: "unauthenticated", message_vi: "Cần đăng nhập." }, { status: 401 });
    default:
      return authResponse;
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
