"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The app header, on every page except the landing page, which draws its own over the photo (D103). */
export function AppChrome({ children }: { children: ReactNode }) {
  return usePathname() === "/" ? null : children;
}
