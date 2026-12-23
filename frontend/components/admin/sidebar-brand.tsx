"use client";

import { PanelLeft } from "lucide-react";
import Link from "next/link";

import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const TITLE = "Trợ lý báo cáo siêu âm tim";

function Toggle({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  const { toggleSidebar } = useSidebar();
  return (
    <Tooltip>
      <TooltipTrigger onClick={toggleSidebar} aria-label={label}
        render={<Button variant="ghost" size="icon" className={className} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side="right">{label} (Ctrl+B)</TooltipContent>
    </Tooltip>
  );
}

/** The top of the admin sidebar: the brand with the button that closes the sidebar. Closed, the logo
 *  itself is the button that opens it, and shows the toggle icon under the pointer or focus. */
export function SidebarBrand() {
  const { isMobile, state } = useSidebar();
  if (!isMobile && state === "collapsed") {
    return (
      <Toggle label="Mở thanh bên" className="group/open size-8 self-center">
        <BrandLogo className="size-6 text-action group-hover/open:hidden group-focus-visible/open:hidden" />
        <PanelLeft aria-hidden className="hidden size-[18px] group-hover/open:block group-focus-visible/open:block" />
      </Toggle>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <Link href="/" aria-label={TITLE}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
        <BrandLogo className="shrink-0 text-action" />
        <span className="text-[13px] leading-4 font-semibold tracking-tight">{TITLE}</span>
      </Link>
      <Toggle label="Đóng thanh bên" className="size-8 shrink-0 text-panel-muted">
        <PanelLeft aria-hidden className="size-[18px]" />
      </Toggle>
    </div>
  );
}
