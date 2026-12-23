"use client";

import { ChartColumn, LogOut, ScrollText, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";

const PAGES = [
  { href: "/admin", label: "Tài khoản", icon: Users },
  { href: "/admin/overview", label: "Tổng quan", icon: ChartColumn },
  { href: "/admin/actions", label: "Nhật ký", icon: ScrollText },
];

const ITEM = "h-10 gap-3 px-3 font-medium data-active:bg-action-soft data-active:font-semibold data-active:text-action data-active:hover:bg-action-soft data-active:hover:text-action";

/** The heading of the page on screen, the same words as its sidebar entry. */
export function AdminHeading() {
  const path = usePathname();
  return <h1 className="text-2xl font-bold">{PAGES.find((page) => page.href === path)?.label ?? "Quản trị"}</h1>;
}

/** The admin pages, with sign-out at the end. It starts below the app header; on a phone it is a
 *  panel over the page, which a chosen link closes. */
export function AdminSidebar() {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon" className="top-(--app-header-h) h-[calc(100svh-var(--app-header-h))]">
      <SidebarContent>
        <nav aria-label="Các trang quản trị">
          <SidebarGroup>
            <SidebarGroupLabel className="px-3">Quản trị</SidebarGroupLabel>
            <SidebarMenu className="gap-1">
              {PAGES.map(({ href, label, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton isActive={path === href} tooltip={label} className={ITEM}
                    render={<Link href={href} aria-current={path === href ? "page" : undefined} onClick={() => setOpenMobile(false)} />}>
                    <Icon aria-hidden />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            {/* A plain anchor: /auth/logout is served by the Auth0 SDK, not by a page. */}
            <SidebarMenuButton tooltip="Đăng xuất" className={ITEM} render={<a href="/auth/logout" />}>
              <LogOut aria-hidden />
              <span>Đăng xuất</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
