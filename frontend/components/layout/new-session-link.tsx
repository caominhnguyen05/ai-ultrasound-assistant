"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { primaryButtonClass } from "@/components/common/primary-button";

/** Hidden on the new-session page itself; the label collapses to the icon below 420 px. */
export function NewSessionLink() {
  const pathname = usePathname();
  if (pathname === "/sessions/new" || pathname === "/sessions") return null;
  return (
    <Link href="/sessions/new" prefetch={false} aria-label="Phiên mới" className={primaryButtonClass()}>
      <Plus aria-hidden /> <span className="hidden min-[420px]:inline">Phiên mới</span>
    </Link>
  );
}
