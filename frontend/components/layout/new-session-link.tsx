"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";

/** Hidden on the new-session page itself; the label collapses to the icon below 420 px. */
export function NewSessionLink() {
  if (usePathname() === "/sessions/new") return null;
  return (
    <Link href="/sessions/new" aria-label="Phiên mới" className={buttonVariants({ size: "sm" })}>
      <Plus aria-hidden /> <span className="hidden min-[420px]:inline">Phiên mới</span>
    </Link>
  );
}
