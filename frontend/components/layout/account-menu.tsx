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

import { ACCOUNT_ITEM, AccountLines, Avatar, getInitial } from "./account-identity";
import type { HeaderUser } from "./app-header";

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

export function AccountMenu({ user }: { user?: HeaderUser }) {
  const { email, hasName, displayName = "Tài khoản" } = getProfile(user);
  const initial = getInitial(displayName);
  const isAdmin = useIsAdmin();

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
          <AccountLines displayName={displayName} email={email} hasName={hasName} />
        </div>
        <DropdownMenuSeparator className="-mx-2 my-2" />
        {isAdmin && (
          <DropdownMenuItem className={ACCOUNT_ITEM} render={<Link href="/admin" />}>
            <ShieldCheck aria-hidden />
            Quản trị
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={ACCOUNT_ITEM}>
          <Settings aria-hidden />
          Cài đặt tài khoản
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-3 my-1" />
        <DropdownMenuItem className={ACCOUNT_ITEM} render={<a href="/auth/logout" />}>
          <LogOut aria-hidden />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
