import Link from "next/link";

import { primaryButtonClass } from "@/components/common/primary-button";

/** The app's primary button, white because it always sits on a photo here (D103). */
const WHITE = primaryButtonClass("bg-white text-landing-ink hover:bg-action-soft focus-visible:ring-white/70");

/** A plain anchor: /auth/login is served by the Auth0 SDK, not by a page. */
export function LoginButton() {
  return <a href="/auth/login?returnTo=/sessions" className={WHITE}>Đăng nhập</a>;
}

export function LandingLink({ href, children }: { href: string; children: string }) {
  return <Link href={href} className={WHITE}>{children}</Link>;
}
