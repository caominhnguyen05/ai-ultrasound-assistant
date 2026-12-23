"use client";

import { LogOut, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getMe } from "@/lib/api/admin";
import { getProfile } from "@/lib/auth/profile";
import { cn } from "@/lib/utils";

import type { HeaderUser } from "./app-header";

const ITEM = "min-h-11 cursor-pointer gap-3 rounded-lg px-3 [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:text-muted-foreground";

/** Whether to offer the admin pages. Only a convenience: the API checks the permission itself. */
function useIsAdmin() {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    getMe().then((me) => { if (active) setIsAdmin(me.is_admin); }, () => undefined);
    return () => { active = false; };
  }, []);
  return isAdmin;
}

function getInitial(name: string) {
  const lastName = name.trim().split(/\s+/).pop() ?? "";
  return Array.from(lastName)[0]?.toLocaleUpperCase("vi-VN") || "T";
}

function Avatar({ initial, className }: { initial: string; className: string }) {
  return (
    <span aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-full bg-action font-semibold text-white", className)}>
      {initial}
    </span>
  );
}

export function AccountMenu({ user }: { user?: HeaderUser }) {
  const { email, hasName, displayName = "Tài khoản" } = getProfile(user);
  const initial = getInitial(displayName);
  const isAdmin = useIsAdmin();
  // Without a real name the box says who is signed in with the email alone, so it appears once.
  const heading = hasName || !email ? displayName : email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="h-10 gap-2.5 rounded-full py-1 pr-1 pl-1 hover:border-transparent hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground sm:pl-3" aria-label={`Tài khoản của ${displayName}`} />}
      >
        <span title={displayName} className="hidden max-w-45 truncate sm:block">{displayName}</span>
        <Avatar initial={initial} className="size-8 text-sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-80 rounded-xl p-2 shadow-lg">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Avatar initial={initial} className="size-11 text-base" />
          <div className="min-w-0">
            {/* An email alone is set smaller so that ordinary addresses fit without being cut. */}
            <div title={heading}
              className={cn("truncate font-semibold", hasName || !email ? "text-sm" : "text-[13px]")}>{heading}</div>
            {hasName && email && <div title={email} className="truncate text-[13px] text-muted-foreground">{email}</div>}
          </div>
        </div>
        <DropdownMenuSeparator className="-mx-2 my-2" />
        {isAdmin && (
          <DropdownMenuItem className={ITEM} render={<Link href="/admin" />}>
            <ShieldCheck aria-hidden />
            Quản trị
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={ITEM}>
          <Settings aria-hidden />
          Cài đặt tài khoản
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-3 my-1" />
        <DropdownMenuItem className={ITEM} render={<a href="/auth/logout" />}>
          <LogOut aria-hidden />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
