import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

/** The way out of a screen that cannot be shown. */
export function HistoryLink() {
  return (
    <Link href="/sessions" className={buttonVariants({ variant: "outline", className: "min-h-10" })}>
      Về lịch sử phiên
    </Link>
  );
}
