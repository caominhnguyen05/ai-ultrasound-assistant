import Link from "next/link";

import { BrandLogo } from "@/components/layout/brand-logo";
import { cn } from "@/lib/utils";

import { LandingLink, LoginButton } from "./landing-button";
import { EDGE } from "./styles";
import type { Viewer } from "./viewer";

const LINKS = [
  ["#ca-kham", "Một ca khám"],
  ["#nguyen-tac", "Nguyên tắc"],
  ["#hoi-dap", "Hỏi đáp"],
] as const;

export function LandingHeader({ viewer }: { viewer: Viewer }) {
  return (
    <header className={cn("absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 py-6 text-white", EDGE)}>
      <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/70">
        <BrandLogo className="shrink-0" />
        <span className="text-[15px]/tight font-semibold tracking-tight text-balance sm:text-[17px]">Trợ lý báo cáo siêu âm tim</span>
      </Link>
      <nav aria-label="Trang giới thiệu" className="flex shrink-0 items-center gap-7">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href}
            className="hidden rounded-sm underline-offset-[6px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/70 md:block">
            {label}
          </a>
        ))}
        {viewer.signedIn ? <LandingLink href="/sessions">Vào ứng dụng</LandingLink> : <LoginButton />}
      </nav>
    </header>
  );
}
