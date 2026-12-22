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

import type { HeaderUser } from "./app-header";

function getDisplayName(user?: HeaderUser) {
  return user?.name?.trim() || user?.nickname?.trim() || "Tài khoản";
}

function getInitial(name: string) {
  const lastName = name.trim().split(/\s+/).pop() ?? "";
  return Array.from(lastName)[0]?.toLocaleUpperCase("vi-VN") || "T";
}

export function AccountMenu({ user }: { user?: HeaderUser }) {
  const displayName = getDisplayName(user);
  const initial = getInitial(displayName);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="h-10 gap-2 px-2" aria-label={`Tài khoản của ${displayName}`} />}
      >
        <span className="max-w-40 truncate">{displayName}</span>
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-action/10 text-sm font-semibold text-action">
          {initial}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-2">
        <div className="flex items-center gap-3 px-2 py-2">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action/10 text-sm font-semibold text-action">
            {initial}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{displayName}</div>
            {user?.email && <div className="truncate text-sm text-muted-foreground">{user.email}</div>}
          </div>
        </div>
        <DropdownMenuSeparator className="my-2" />
        <DropdownMenuItem className="min-h-10 cursor-pointer">
          <Settings aria-hidden />
          Cài đặt
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-2" />
        <DropdownMenuItem className="min-h-10 cursor-pointer" render={<a href="/auth/logout" />}>
          <LogOut aria-hidden />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
