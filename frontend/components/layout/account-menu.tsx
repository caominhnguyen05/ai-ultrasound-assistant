"use client";

import { LogOut, Settings } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import type { HeaderUser } from "./app-header";

const ITEM = "min-h-11 cursor-pointer gap-3 rounded-lg px-3 [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:text-muted-foreground";

/** Auth0 puts the email in `name` when the account has no real name. */
function getProfile(user?: HeaderUser) {
  const email = user?.email?.trim() || undefined;
  const name = user?.name?.trim() || undefined;
  const hasName = Boolean(name && name !== email);
  const displayName = (hasName ? name : user?.nickname?.trim() || email?.split("@")[0]) || "Tài khoản";
  return { email, hasName, displayName };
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
  const { email, hasName, displayName } = getProfile(user);
  const initial = getInitial(displayName);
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
