import Link from "next/link";
import { Suspense } from "react";

import { primaryButtonClass } from "@/components/common/primary-button";

import { AccountMenu } from "./account-menu";
import { HideOnAdminPages } from "./app-chrome";
import { HistoryNavLink } from "./history-nav-link";
import { NewSessionLink } from "./new-session-link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { PageContainer } from "./page-container";

const TITLE = "Trợ lý báo cáo siêu âm tim";

/** App header (D85): brand link to the landing page and "Lịch sử phiên" (D105), "Phiên mới". Sticky at the top
 *  (height `--app-header-h`); the report tab bar and recorder panel sit below it. Not on the admin
 *  pages, unless a doctor opens one and gets the 404 page there. */
export type HeaderAuth = "in" | "out" | "off" | "pending";

export type HeaderUser = {
  name?: string;
  nickname?: string;
  email?: string;
};

/** `auth`: "out" shows only the sign-in link; "in" adds the profile menu; "off" (local development
 *  without login) shows the history and new-session links; an `admin` gets neither (D109); "pending" shows the brand while the session is read. */
export function AppHeader({ auth = "off", user, admin = false }: { auth?: HeaderAuth; user?: HeaderUser; admin?: boolean }) {
  const header = (
    <header className="sticky top-0 z-30 h-14 border-b bg-background">
      <PageContainer className="flex h-full items-center justify-between gap-4">
        <Link href="/" prefetch={false} aria-label={TITLE}
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <BrandLogo className="shrink-0 text-action" />
          <span className="truncate font-semibold tracking-tight">{TITLE}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {(auth === "in" || auth === "off") && !admin && (
            /* usePathname() must stream inside Suspense (blocking-prerender-client-hook). */
            <Suspense fallback={null}>
              <HistoryNavLink />
              <NewSessionLink />
            </Suspense>
          )}
          {/* Plain anchors: /auth/* is served by the Auth0 SDK, not by a page. */}
          {auth === "out" && (
            <a href="/auth/login?returnTo=/sessions" className={primaryButtonClass()}>Đăng nhập</a>
          )}
          {auth === "in" && <AccountMenu user={user} admin={admin} />}
        </div>
      </PageContainer>
    </header>
  );
  if (auth === "out" || (auth === "in" && !admin)) return header;
  // usePathname() must stream inside Suspense; until then the header stands as it is.
  return (
    <Suspense fallback={header}>
      <HideOnAdminPages>{header}</HideOnAdminPages>
    </Suspense>
  );
}
