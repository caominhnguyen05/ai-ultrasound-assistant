"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const TABS = [
  { href: "/admin", label: "Tài khoản" },
  { href: "/admin/overview", label: "Tổng quan" },
  { href: "/admin/actions", label: "Nhật ký" },
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Các trang quản trị" className="flex gap-1 border-b">
      {TABS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className={cn(
            "-mb-px rounded-t-[6px] border-b-2 border-transparent px-3 py-2.5 text-sm font-semibold text-panel-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            path === href && "border-action text-action hover:text-action",
          )}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
