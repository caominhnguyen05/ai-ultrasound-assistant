import { cn } from "@/lib/utils";

/** How a signed-in account is drawn, in the header menu and in the admin sidebar. */

export const ACCOUNT_ITEM = "min-h-11 cursor-pointer gap-3 rounded-lg px-3 [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:text-muted-foreground";

export function getInitial(name: string) {
  const lastName = name.trim().split(/\s+/).pop() ?? "";
  return Array.from(lastName)[0]?.toLocaleUpperCase("vi-VN") || "T";
}

export function Avatar({ initial, className }: { initial: string; className: string }) {
  return (
    <span aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-full bg-action font-semibold text-white", className)}>
      {initial}
    </span>
  );
}

/** Name over email. Without a real name the email alone says who is signed in, so it appears once. */
export function AccountLines({ displayName, email, hasName }: { displayName: string; email?: string; hasName: boolean }) {
  const heading = hasName || !email ? displayName : email;
  return (
    <span className="grid min-w-0 text-left">
      {/* An email alone is set smaller so that ordinary addresses fit without being cut. */}
      <span title={heading}
        className={cn("truncate font-semibold", hasName || !email ? "text-sm" : "text-[13px]")}>{heading}</span>
      {hasName && email && <span title={email} className="truncate text-[13px] text-muted-foreground">{email}</span>}
    </span>
  );
}
