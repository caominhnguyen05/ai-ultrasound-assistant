"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";

export function HistoryLink() {
  const active = usePathname() === "/sessions";
  return (
    <Link href="/sessions" aria-label="Lịch sử" aria-current={active ? "page" : undefined}
      className={buttonVariants({ size: "sm", variant: active ? "secondary" : "ghost" })}>
      <History aria-hidden /> <span className="hidden min-[420px]:inline">Lịch sử</span>
    </Link>
  );
}
