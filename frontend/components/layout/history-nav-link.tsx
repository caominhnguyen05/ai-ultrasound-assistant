"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";

/** The way from an exam back to the history page (D105). Hidden on the history page itself; the
 *  label collapses to the icon on narrow screens. */
export function HistoryNavLink() {
  if (usePathname() === "/sessions") return null;
  return (
    <Link href="/sessions" prefetch={false} aria-label="Lịch sử phiên"
      className={buttonVariants({
        variant: "ghost",
        className: "h-10 gap-2 rounded-[6px] px-3 font-semibold hover:border-transparent hover:bg-muted hover:text-foreground [&_svg:not([class*='size-'])]:size-[18px]",
      })}>
      <History aria-hidden /> <span className="hidden md:inline">Lịch sử phiên</span>
    </Link>
  );
}
