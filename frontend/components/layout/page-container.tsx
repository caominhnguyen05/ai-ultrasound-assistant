import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * D85: the one horizontal frame shared by the app header and every page, so
 * their left edges line up at every width. Full width with responsive padding
 * below 1280 px; capped at 1280 px and centred above.
 */
export const PAGE_CONTAINER = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

export function PageContainer({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="page-container" className={cn(PAGE_CONTAINER, className)} {...props} />;
}
