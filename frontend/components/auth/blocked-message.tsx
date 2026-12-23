"use client";

import { useSearchParams } from "next/navigation";

/** Why the account may not use the app; the reason comes from `goToBlockedPage`. */
export function BlockedMessage() {
  const unregistered = useSearchParams().get("reason") === "unregistered";
  return (
    <p className="text-muted-foreground">
      {unregistered
        ? "Tài khoản chưa được cấp quyền sử dụng. Vui lòng liên hệ quản trị viên."
        : "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."}
    </p>
  );
}
