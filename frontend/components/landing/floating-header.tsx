"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Far enough that a small nudge at the top of the page does not toggle the box. */
const FLOAT_AFTER = 24;

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** Landing header frame, always on screen (D106). Over the hero it is transparent; once the page is
 *  scrolled it is a dark floating box. Its content keeps its horizontal place, so only the
 *  background, the shadow and a small upward shift are animated. */
export function FloatingHeader({ children }: { children: ReactNode }) {
  const floating = useSyncExternalStore(subscribeScroll, () => window.scrollY > FLOAT_AFTER, () => false);
  return (
    // The outer padding plus the box's own equals the page's EDGE padding.
    <header className="pointer-events-none fixed inset-x-0 top-3 z-30 px-[calc(clamp(20px,4.5vw,72px)-12px)] text-white md:px-[calc(clamp(20px,4.5vw,72px)-20px)]">
      <div className={cn(
        "pointer-events-auto flex h-14 items-center justify-between gap-4 rounded-[10px] px-3 transition-[background-color,box-shadow,translate] duration-300 ease-out motion-reduce:transition-none md:px-5",
        floating ? "bg-landing-ink shadow-[0_10px_30px_rgb(8_30_44/.28)]" : "translate-y-1 bg-landing-ink/0",
      )}>
        {children}
      </div>
    </header>
  );
}
