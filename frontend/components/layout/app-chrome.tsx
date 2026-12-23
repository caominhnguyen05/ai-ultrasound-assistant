"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The app header, on every page except the landing page, which draws its own over the photo (D103). */
export function AppChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/") return null;
  // The admin sidebar sits at the edge of the window, so the header above it is full width too.
  if (path === "/admin" || path.startsWith("/admin/")) {
    return <div className="contents [&_[data-slot=page-container]]:max-w-none">{children}</div>;
  }
  return children;
}
