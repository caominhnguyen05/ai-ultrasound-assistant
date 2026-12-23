import Link from "next/link";

import { primaryButtonClass } from "@/components/common/primary-button";

/** The app's primary button, white because it always sits on a photo here (D103). */
const WHITE = primaryButtonClass("bg-white text-landing-ink transition-[background-color,scale,translate] duration-200 hover:-translate-y-0.5 hover:bg-action-soft active:translate-y-0 active:scale-[.97] focus-visible:ring-white/70 motion-reduce:translate-none motion-reduce:scale-none");

/** A plain anchor: /auth/login is served by the Auth0 SDK, not by a page. */
export function LoginButton() {
  return <a href="/auth/login?returnTo=/sessions" className={WHITE}>Đăng nhập</a>;
}

/** Where someone signed in goes to work: an admin has no exam sessions (D109). */
export function StartLink({ admin }: { admin?: boolean }) {
  return admin
    ? <LandingLink href="/admin">Vào trang quản trị</LandingLink>
    : <LandingLink href="/sessions/new">Tạo phiên mới</LandingLink>;
}

export function LandingLink({ href, children }: { href: string; children: string }) {
  return <Link href={href} className={WHITE}>{children}</Link>;
}
