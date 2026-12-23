"use client";

import { LogOut } from "lucide-react";

import { ACCOUNT_ITEM, AccountLines, Avatar, getInitial } from "@/components/layout/account-identity";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { getProfile } from "@/lib/auth/profile";
import { cn } from "@/lib/utils";

export type SignedIn = { name?: string; email?: string };

/** Who is signed in, at the end of the sidebar; pressing it opens a box above with sign-out. */
export function SidebarAccount({ account }: { account: SignedIn }) {
  const { email, hasName, displayName = "Tài khoản" } = getProfile(account);
  const initial = getInitial(displayName);
  const identity = { displayName, email, hasName };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`Tài khoản của ${displayName}`}
            render={<SidebarMenuButton size="lg" className="gap-2.5 rounded-full hover:bg-muted aria-expanded:bg-muted" />}>
            <Avatar initial={initial} className="size-8 text-sm" />
            <span className="grid min-w-0 group-data-[collapsible=icon]:hidden">
              <AccountLines {...identity} />
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-66 rounded-2xl p-2 shadow-lg">
            <div className="flex items-center gap-2.5 px-2.5 py-1">
              <Avatar initial={initial} className="size-8 text-sm" />
              <AccountLines {...identity} />
            </div>
            <DropdownMenuSeparator className="-mx-2 my-2" />
            {/* A plain anchor: /auth/logout is served by the Auth0 SDK, not by a page. */}
            <DropdownMenuItem className={cn(ACCOUNT_ITEM, "min-h-8 gap-2.5 px-2.5 [&_svg:not([class*='size-'])]:size-4")} render={<a href="/auth/logout" />}>
              <LogOut aria-hidden />
              Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
